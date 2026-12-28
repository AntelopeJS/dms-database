import {
	CROSS_INSTANCE,
	IsStagedObject,
	type Schema,
	type StagedObject,
	ValueProxy,
} from '@antelopejs/interface-database/staged-query'
import { javascriptLanguage } from '@codemirror/lang-javascript'
import { isCellValue, isNumber, isRecord, isText } from '../utils/values'
import { INSTANCE_METHODS, QUERY_METHODS, SCHEMA_METHODS } from './completion'

/** Where a query text breaks (1-based line and column). */
export interface SyntaxPlace {
	line: number
	column: number
}

export type QueryInputProblem =
	| { kind: 'syntax'; place: SyntaxPlace }
	| { kind: 'not_allowed'; text: string; place: SyntaxPlace }
	| { kind: 'unknown_schema'; schema: string }

/**
 * A query the console could not send, for a reason it can name: a syntax
 * error or a part the query language does not have, with its place, or a
 * schema the workspace does not have. The message is English; the console
 * words it from `problem`.
 */
export class QueryInputError extends Error {
	readonly problem: QueryInputProblem

	constructor(message: string, problem: QueryInputProblem) {
		super(message)
		this.name = 'QueryInputError'
		this.problem = problem
	}
}

type Callback = (...values: StagedObject[]) => QueryTextValue

export type QueryTextValue =
	| string
	| number
	| boolean
	| null
	| undefined
	| typeof CROSS_INSTANCE
	| StagedObject
	| Callback
	| QueryTextValue[]
	| { [name: string]: QueryTextValue }

type Schemas = ReadonlyMap<string, Schema<unknown, unknown>>

type Scope = ReadonlyMap<string, StagedObject>

type Step<Value extends QueryTextValue = QueryTextValue> = (
	scope: Scope,
) => Value

const OPERATIONS = new Set([
	...SCHEMA_METHODS,
	...INSTANCE_METHODS,
	...QUERY_METHODS,
	'listInstances',
	'cast',
	'union',
	'join',
	'joinInner',
	'group',
	'and',
	'or',
	'not',
	'eq',
	'ne',
	'gt',
	'ge',
	'lt',
	'le',
	'add',
	'sub',
	'mul',
	'div',
	'mod',
	'round',
	'ceil',
	'floor',
	'band',
	'bor',
	'bxor',
	'bnot',
	'blshift',
	'brshift',
	'brshiftPreserveSign',
	'during',
	'epoch',
	'timeofday',
	'year',
	'month',
	'day',
	'dayofweek',
	'dayofyear',
	'hours',
	'minutes',
	'seconds',
	'split',
	'concat',
	'upcase',
	'downcase',
	'strlen',
	'match',
	'index',
	'includes',
	'isempty',
	'merge',
	'keys',
	'values',
	'hasfields',
])

const CONSTANTS = new Map<string, QueryTextValue>([
	['CROSS_INSTANCE', CROSS_INSTANCE],
	['undefined', undefined],
	['null', null],
	['true', true],
	['false', false],
])

const ARITHMETIC = new Map<string, (left: number, right: number) => number>([
	['+', (left, right) => left + right],
	['-', (left, right) => left - right],
	['*', (left, right) => left * right],
	['/', (left, right) => left / right],
	['%', (left, right) => left % right],
])

const PRECEDENCE = [
	['+', '-'],
	['*', '/', '%'],
]

const TOKEN_KINDS = ['number', 'text', 'name', 'sign'] as const

interface Token {
	kind: (typeof TOKEN_KINDS)[number] | 'end'
	text: string
	at: number
}

const TOKEN = new RegExp(
	[
		/(?:\s|\/\/.*|\/\*[\s\S]*?\*\/)+/,
		/(?<number>0x[\da-f_]+|\.?\d(?:e[+-]\d|[\w.])*)/i,
		/(?<text>"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'|`(?:[^`\\$]|\\[\s\S]|\$(?!\{))*`)/,
		/(?<name>[\p{ID_Start}$_][\p{ID_Continue}$]*)/u,
		/(?<sign>=>|\.{3}|\?\.|&&|\|\||\?\?|\+\+|--|\*\*|[=!]==?|[<>]=|[\s\S])/,
	]
		.map((part) => part.source)
		.join('|'),
	'giu',
)

function tokensOf(text: string): Token[] {
	const tokens: Token[] = []
	for (const { groups = {}, index } of text.matchAll(TOKEN)) {
		const kind = TOKEN_KINDS.find((name) => groups[name])
		if (kind) tokens.push({ kind, text: groups[kind], at: index })
	}
	return [...tokens, { kind: 'end', text: '', at: text.length }]
}

function callbackOpenings(tokens: Token[]): ReadonlySet<Token> {
	const lists = new Set<Token>()
	const open: Token[] = []
	for (const [index, token] of tokens.entries()) {
		if (token.text === '(') open.push(token)
		if (token.text !== ')') continue
		const opening = open.pop()
		if (opening && tokens[index + 1].text === '=>') lists.add(opening)
	}
	return lists
}

const ESCAPE =
	/\\(?:u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|(0(?!\d)|[^\dxu]))?/g

const ESCAPED = new Map([
	['n', '\n'],
	['t', '\t'],
	['r', '\r'],
	['b', '\b'],
	['f', '\f'],
	['v', '\v'],
	['0', '\0'],
	['\n', ''],
])

function placeAt(text: string, offset: number): SyntaxPlace {
	const before = text.slice(0, offset)
	return {
		line: before.split('\n').length,
		column: offset - before.lastIndexOf('\n'),
	}
}

/**
 * Where the JavaScript parser of the editor stops on a query text: the first
 * error node of its tree; null when it parses.
 */
export function findSyntaxPlace(text: string): SyntaxPlace | null {
	let at: number | null = null
	javascriptLanguage.parser.parse(text).iterate({
		enter(node) {
			if (at !== null) return false
			if (!node.type.isError) return undefined
			at = node.from
			return false
		},
	})
	return at === null ? null : placeAt(text, at)
}

type Operation = (
	this: StagedObject,
	...values: QueryTextValue[]
) => StagedObject

function isOperation(value: unknown): value is Operation {
	return typeof value === 'function'
}

class QueryReader {
	private readonly text: string
	private readonly schemas: Schemas
	private readonly tokens: Token[]
	private readonly callbackOpenings: ReadonlySet<Token>
	private parameters: ReadonlySet<string> = new Set()
	private position = 0

	constructor(text: string, schemas: Schemas) {
		this.text = text
		this.schemas = schemas
		this.tokens = tokensOf(text)
		this.callbackOpenings = callbackOpenings(this.tokens)
	}

	read(): Step {
		const step = this.expression()
		const after = this.token
		while (this.token.text === ';') this.position += 1
		if (this.token.kind !== 'end') throw this.refusal(after)
		return step
	}

	private get token(): Token {
		return this.tokens[this.position]
	}

	private take(): Token {
		const { token } = this
		this.position += 1
		return token
	}

	private expect(sign: string): void {
		if (this.token.text !== sign) throw this.refusal(this.token)
		this.position += 1
	}

	private refusal(token: Token): QueryInputError {
		const broken = findSyntaxPlace(this.text)
		const place = broken ?? placeAt(this.text, token.at)
		const where = `line ${place.line}, column ${place.column}`
		return broken || token.kind === 'end'
			? new QueryInputError(`Syntax error at ${where}`, {
					kind: 'syntax',
					place,
				})
			: new QueryInputError(
					`"${token.text}" is not allowed in a query (${where})`,
					{ kind: 'not_allowed', text: token.text, place },
				)
	}

	private expression(): Step {
		const isCallback =
			this.callbackOpenings.has(this.token) ||
			(this.token.kind === 'name' &&
				this.tokens[this.position + 1].text === '=>')
		return isCallback ? this.callback() : this.arithmetic(PRECEDENCE)
	}

	private callback(): Step {
		const names = this.callbackOpenings.has(this.token)
			? this.items(')', () => this.parameter())
			: [this.parameter()]
		this.expect('=>')
		if (this.token.text === '{') throw this.refusal(this.token)
		const outer = this.parameters
		this.parameters = new Set([...outer, ...names])
		const body = this.expression()
		this.parameters = outer
		return (scope) =>
			(...values: StagedObject[]) => {
				const inner = new Map(scope)
				names.forEach((name, index) => inner.set(name, values[index]))
				return body(inner)
			}
	}

	private parameter(): string {
		const token = this.take()
		if (token.kind !== 'name') throw this.refusal(token)
		return token.text
	}

	private arithmetic([signs, ...tighter]: string[][]): Step {
		if (!signs) return this.negation()
		let step = this.arithmetic(tighter)
		while (signs.includes(this.token.text))
			step = this.computation(step, this.take(), this.arithmetic(tighter))
		return step
	}

	private computation(left: Step, sign: Token, right: Step): Step {
		const compute = ARITHMETIC.get(sign.text)
		return (scope) => {
			const a = left(scope)
			const b = right(scope)
			if (compute && isNumber(a) && isNumber(b)) return compute(a, b)
			if (sign.text === '+' && isText(a) && isText(b)) return a + b
			throw this.refusal(sign)
		}
	}

	private negation(): Step {
		if (this.token.text !== '-') return this.chain()
		const sign = this.take()
		const operand = this.negation()
		return (scope) => {
			const value = operand(scope)
			if (!isNumber(value)) throw this.refusal(sign)
			return -value
		}
	}

	private chain(): Step {
		let step = this.start()
		while (this.token.text === '.' || this.token.text === '[')
			step = this.operation(step)
		return step
	}

	private operation(target: Step): Step {
		const { key, name } = this.member()
		if (!OPERATIONS.has(name) || this.token.text !== '(')
			throw this.refusal(key)
		const values = this.values(')')
		return (scope) => {
			const receiver = target(scope)
			if (!IsStagedObject(receiver) || !isRecord(receiver))
				throw this.refusal(key)
			const operation = receiver[name]
			if (!isOperation(operation)) throw this.refusal(key)
			return operation.call(receiver, ...values(scope))
		}
	}

	private member() {
		const isQuoted = this.take().text === '['
		const key = this.take()
		if (key.kind !== (isQuoted ? 'text' : 'name')) throw this.refusal(key)
		if (isQuoted) this.expect(']')
		return { key, name: isQuoted ? this.unquoted(key) : key.text }
	}

	private start(): Step {
		const { token } = this
		if (token.text === '[') return this.values(']')
		if (token.text === '{') return this.record()
		this.position += 1
		if (token.kind === 'name') return this.named(token)
		if (token.kind === 'number') return this.number(token)
		if (token.kind === 'text') {
			const text = this.unquoted(token)
			return () => text
		}
		if (token.text !== '(') throw this.refusal(token)
		const step = this.expression()
		this.expect(')')
		return step
	}

	private named(token: Token): Step {
		const name = token.text
		if (this.parameters.has(name)) return (scope) => scope.get(name)
		if (CONSTANTS.has(name)) return () => CONSTANTS.get(name)
		const isRoot = name === 'schemas' || name === 'ValueProxy'
		if (!isRoot || !['.', '['].includes(this.token.text))
			throw this.refusal(token)
		const member = this.member()
		if (name === 'schemas') return this.schema(member.name)
		if (member.name !== 'constant' || this.token.text !== '(')
			throw this.refusal(member.key)
		return this.constant(member.key, this.values(')'))
	}

	private schema(id: string): Step {
		return () => {
			const schema = this.schemas.get(id)
			if (schema) return schema
			throw new QueryInputError(`Unknown schema "${id}"`, {
				kind: 'unknown_schema',
				schema: id,
			})
		}
	}

	private constant(key: Token, values: Step<QueryTextValue[]>): Step {
		return (scope) => {
			const [value] = values(scope)
			if (!isCellValue(value)) throw this.refusal(key)
			return ValueProxy.constant(value)
		}
	}

	private number(token: Token): Step {
		const digits = token.text.replaceAll('_', '')
		const value = Number(digits)
		if (Number.isNaN(value) || /^0\d/.test(digits)) throw this.refusal(token)
		return () => value
	}

	private unquoted(token: Token): string {
		return token.text
			.slice(1, -1)
			.replace(
				ESCAPE,
				(
					_escape: string,
					braced: string | undefined,
					four: string | undefined,
					two: string | undefined,
					character: string | undefined,
				) => {
					const code = braced ?? four ?? two
					if (code) return String.fromCodePoint(Number.parseInt(code, 16))
					if (!character) throw this.refusal(token)
					return ESCAPED.get(character) ?? character
				},
			)
	}

	private values(close: string): Step<QueryTextValue[]> {
		const steps = this.items(close, () => this.expression())
		return (scope) => steps.map((step) => step(scope))
	}

	private record(): Step {
		const fields = this.items('}', () => this.field())
		return (scope) =>
			Object.fromEntries(fields.map(({ name, value }) => [name, value(scope)]))
	}

	private field() {
		const key = this.take()
		const name = key.kind === 'text' ? this.unquoted(key) : key.text
		const isKey = key.kind === 'text' || key.kind === 'name'
		if (!isKey || name === '__proto__' || this.token.text !== ':')
			throw this.refusal(key)
		this.position += 1
		return { name, value: this.expression() }
	}

	private items<Item>(close: string, read: () => Item): Item[] {
		const items: Item[] = []
		this.position += 1
		while (this.token.text !== close) {
			items.push(read())
			if (this.token.text !== close) this.expect(',')
		}
		this.position += 1
		return items
	}
}

/**
 * Gives the value a query text stands for. The whole text is read before any
 * of it runs. A name is a parameter, a schema or a constant, only staged
 * objects have operations, and a text has no way to call a callback it
 * holds: it reaches nothing else, and it always ends.
 */
export function interpretQuery(text: string, schemas: Schemas): QueryTextValue {
	return new QueryReader(text, schemas).read()(new Map())
}
