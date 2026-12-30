import {
	CROSS_INSTANCE,
	Schema,
	StagedObject,
	ValueProxy,
} from '@antelopejs/interface-database/staged-query'
import fc from 'fast-check'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
	interpretQuery,
	QueryInputError,
	type QueryInputProblem,
	type QueryTextValue,
} from '../app/build/query/interpreter'
import {
	containsMutations,
	encodeStaged,
} from '../app/build/utils/stagedSerialization'
import { isObject, isRecord } from '../app/build/utils/values'
import { queryText } from './fixtures/queryTexts'

interface Row {
	_id: string
	name: string
	status: string
	note: string | undefined
	total: number
	numbers: number[]
}

const shop = new Schema<Record<'orders' | 'products', Row>>('shop', {})
const core = new Schema<{ users: Row }>('dms-core', {})
const schemas = new Map<string, Schema<unknown, unknown>>([
	['shop', shop],
	['dms-core', core],
])
const ORDERS = 'schemas.shop.instance().table("orders")'
const orders = shop.instance().table('orders')
const products = shop.instance().table('products')

function requestOf(build: () => QueryTextValue) {
	Reflect.set(StagedObject, 'nextargid', 0)
	return encodeStaged(build())
}

function problemOf(text: string): QueryInputProblem {
	try {
		interpretQuery(text, schemas)
	} catch (error) {
		if (error instanceof QueryInputError) return error.problem
		throw error
	}
	throw new Error(`Accepted: ${text}`)
}

function isRefused(text: string): boolean {
	try {
		interpretQuery(text, schemas)
	} catch (error) {
		return error instanceof QueryInputError
	}
	return false
}

function namesOf(staged: StagedObject): string[] {
	const names: string[] = []
	for (
		let owner: unknown = Object.getPrototypeOf(staged);
		isObject(owner) && owner !== Object.prototype;
		owner = Object.getPrototypeOf(owner)
	)
		names.push(...Object.getOwnPropertyNames(owner))
	return names
}

function isFunction(value: unknown): value is CallableFunction {
	return value instanceof Function
}

describe('the query language', () => {
	it.each<[string, () => StagedObject]>([
		[
			`${ORDERS}.orderBy("created_at", "desc").slice(0, 10)`,
			() => orders.orderBy('created_at', 'desc').slice(0, 10),
		],
		[
			'schemas["dms-core"].instance("eu").table(\'users\').count()',
			() => core.instance('eu').table('users').count(),
		],
		[
			'schemas.shop.instance(CROSS_INSTANCE).table(`orders`)',
			() => shop.instance(CROSS_INSTANCE).table('orders'),
		],
		[
			`${ORDERS}.filter((row) => row.key("total").ge(-1.5).and(row.key("note").ne(undefined)))`,
			() =>
				orders.filter((row) =>
					row.key('total').ge(-1.5).and(row.key('note').ne(undefined)),
				),
		],
		[
			`${ORDERS}.joinInner(schemas.shop.instance().table("products"), (order, product) => order.key("name").eq(product.key("_id")), (order, product) => ({ order: order, "its name": product.key("name") }))`,
			() =>
				orders.joinInner(
					products,
					(order, product) => order.key('name').eq(product.key('_id')),
					(order, product) => ({ order, 'its name': product.key('name') }),
				),
		],
		[
			`${ORDERS}.map((a) => a.key("numbers").map((b) => b.add(a.key("total"))))`,
			() =>
				orders.map((a) => a.key('numbers').map((b) => b.add(a.key('total')))),
		],
		[
			`${ORDERS}.map((schemas) => schemas.key("status"))`,
			() => orders.map((row) => row.key('status')),
		],
		[
			`${ORDERS}.filter((row) => ValueProxy.constant(["paid", "new"]).includes(row.key("status")))`,
			() =>
				orders.filter((row) =>
					ValueProxy.constant<string[]>(['paid', 'new']).includes(
						row.key('status'),
					),
				),
		],
		[
			`${ORDERS}.insert([{ total: 1, constructor: "x", tags: [null, true] }, {}], { conflict: "update", })`,
			() =>
				orders.insert(
					[{ total: 1, constructor: 'x', tags: [null, true] }, {}],
					{
						conflict: 'update',
					},
				),
		],
		[
			`${ORDERS}.getAll([0xff, 1_000, .5, 3 * 24 - 8 / 2 % 3 - 1, "a" + "b"])`,
			() => orders.getAll([255, 1000, 0.5, 70, 'ab']),
		],
		[
			`${ORDERS}.get("it's \\"\\u00e9\\x41\\u{1F600}\\t\\\\d\\\n.")`,
			() => orders.get('it\'s "éA😀\t\\d.'),
		],
		[
			`// the count\n${ORDERS} /* of */\n\t["count"](/* all */)`,
			() => orders.count(),
		],
	])('builds the request of %s', (text, build) => {
		expect(requestOf(() => interpretQuery(text, schemas))).toEqual(
			requestOf(build),
		)
	})

	it('reads a chain of a thousand operations', () => {
		const numbers = Array.from({ length: 1000 }, (_, index) => index)
		const chain = numbers.map((n) => `.or(row.key("total").eq(${n}))`).join('')
		const text = `${ORDERS}.filter((row) => row.key("total").eq(-1)${chain})`
		expect(requestOf(() => interpretQuery(text, schemas))).toEqual(
			requestOf(() =>
				orders.filter((row) =>
					numbers.reduce(
						(any, n) => any.or(row.key('total').eq(n)),
						row.key('total').eq(-1),
					),
				),
			),
		)
	})

	it('has every operation of the staged queries but their internals and the writes the console does not confirm', () => {
		const staged: [StagedObject, string][] = [
			[shop, 'schemas.shop'],
			[shop.instance(), 'schemas.shop.instance()'],
			[orders, ORDERS],
			[orders.count(), `${ORDERS}.count()`],
			[orders.get('a'), `${ORDERS}.get("a")`],
			[ValueProxy.constant('a'), 'ValueProxy.constant("a")'],
		]
		const refused = staged.flatMap(([value, text]) =>
			namesOf(value).filter((name) =>
				isRefused(`${text}.${name}((row) => row, (row) => row)`),
			),
		)
		expect(new Set(refused)).toEqual(
			new Set([
				'atomicMutation',
				'build',
				'callfunc',
				'constructor',
				'createInstance',
				'destroyInstance',
				'stage',
				'waitForIndexes',
				'withTimezone',
			]),
		)
	})
})

describe('staged serialization', () => {
	it('encodes staged queries and detects top-level and nested mutations', () => {
		expect(containsMutations(orders.count())).toBe(false)
		expect(containsMutations(orders.insert({ total: 1 }))).toBe(true)
		expect(containsMutations(orders.get('a').update({ total: 2 }))).toBe(true)
		expect(containsMutations(orders.get('a').replace({ total: 2 }))).toBe(true)
		expect(containsMutations(orders.get('a').delete())).toBe(true)
		expect(
			containsMutations(ValueProxy.constant(orders.get('a').delete())),
		).toBe(true)
		expect(containsMutations({ plain: true })).toBe(false)
		expect(encodeStaged(CROSS_INSTANCE)).toBe('__CROSS_INSTANCE__')
		expect(encodeStaged({ a: [1, 'x', true, null] })).toEqual({
			a: [1, 'x', true, null],
		})
	})

	it('detects mutations nested inside QueryStage func wrappers and plain containers', () => {
		expect(containsMutations(orders.map(() => orders.get('a').delete()))).toBe(
			true,
		)
		expect(
			containsMutations(
				orders.map((row) => ({
					id: row.key('_id'),
					removed: orders.get('a').delete(),
				})),
			),
		).toBe(true)
		expect(
			containsMutations(orders.map(() => [orders.insert({ total: 1 })])),
		).toBe(true)
		expect(
			containsMutations(
				orders.map(() => orders.map(() => orders.get('a').delete())),
			),
		).toBe(true)
		expect(
			containsMutations(
				orders.filter(() =>
					ValueProxy.constant(orders.get('a').delete()).cast<boolean>(),
				),
			),
		).toBe(true)
		expect(
			containsMutations(
				orders.join(
					products,
					() => true,
					() => orders.get('a').delete(),
				),
			),
		).toBe(true)
		expect(containsMutations(orders.map((row) => row.key('total')))).toBe(false)
		expect(
			containsMutations(orders.map(() => ({ stage: 'delete', args: [] }))),
		).toBe(false)

		interface CyclicNode {
			self?: CyclicNode
			removed?: StagedObject
		}
		const cyclic: CyclicNode = {}
		cyclic.self = cyclic
		expect(containsMutations(orders.map(() => cyclic))).toBe(false)

		const cyclicWithMutation: CyclicNode = {
			removed: orders.get('a').delete(),
		}
		cyclicWithMutation.self = cyclicWithMutation
		expect(containsMutations(orders.map(() => cyclicWithMutation))).toBe(true)
	})
})

describe('what a query cannot hold', () => {
	it.each<[text: string, part: string, before?: string]>([
		['fetch("/api")', 'fetch'],
		['window', 'window'],
		['globalThis.document', 'globalThis'],
		['document.cookie', 'document'],
		['Schema.get("shop")', 'Schema'],
		['eval("1")', 'eval'],
		['alert`1`', 'alert'],
		[`${ORDERS}.get(crypto.randomUUID())`, 'crypto'],
		[
			`${ORDERS}.filter((row) => row.key("a").eq(localStorage))`,
			'localStorage',
		],
		[`${ORDERS}.get(() => fetch)`, 'fetch'],
		[`${ORDERS}.filter((row) => row.key("at").gt(new Date()))`, 'new'],

		[`${ORDERS}.constructor`, 'constructor'],
		[`${ORDERS}["constructor"]`, '"constructor"'],
		[`${ORDERS}[\`constructor\`]()`, '`constructor`'],
		[`${ORDERS}["\\x63onstructor"]()`, '"\\x63onstructor"'],
		[`${ORDERS}["const" + "ructor"]`, '+'],
		[`${ORDERS}.filter((row) => row.constructor("a"))`, 'constructor'],
		[`${ORDERS}.filter(({ constructor }) => 1)`, '{'],
		['[].constructor', 'constructor'],
		['"".constructor', 'constructor'],
		['({}).constructor', 'constructor'],
		['ValueProxy.constructor("a")', 'constructor'],
		['ValueProxy.constant.constructor', 'constant'],
		[`${ORDERS}.__proto__`, '__proto__'],
		[`${ORDERS}["__proto__"]`, '"__proto__"'],
		['({ __proto__: 1 })', '__proto__'],
		['({ "\\x5f_proto__": 1 })', '"\\x5f_proto__"'],

		['Function("return 1")()', 'Function'],
		['((row) => row).constructor("return 1")()', 'constructor'],
		[`${ORDERS}.filter["constructor"]("return 1")()`, 'filter'],
		['[].map((row) => row)', 'map'],
		['"a".concat("b")', 'concat'],

		['schemas.shop = 1', '='],
		['let a = 1', 'let'],
		[`${ORDERS}.filter((row) => row = 1)`, '=', 'row '],
		['delete schemas.shop', 'delete'],

		['import("a")', 'import'],
		['import a from "a"', 'import'],
		['import.meta', 'import'],
		['this', 'this'],
		[`${ORDERS}.filter(() => this)`, 'this'],

		['while (true) {}', 'while'],
		['for (;;) {}', 'for'],
		['((f) => f(f))((g) => g(g))', '(', 'f'],
		[`${ORDERS}.filter(() => { while (true) {} })`, '{'],
		['(function f() { return f() })()', 'function'],

		[`${ORDERS}.filter((row) => row.key("total") > 5)`, '>', ' '],
		[`${ORDERS}.filter((row) => row.key("total") * 2)`, '*'],
		[`${ORDERS}.get(-"1")`, '-'],
		[`${ORDERS}.get(1 + "1")`, '+'],
		[`${ORDERS}.filter((row) => row.key("a") && 1)`, '&&'],
		[`${ORDERS}.filter((row) => !row.key("a"))`, '!'],
		[`${ORDERS}.filter((row) => row.status.eq(1))`, 'status'],
		[`${ORDERS}.filter((row, i = 1) => row)`, '=', 'i '],
		[`${ORDERS}.pluck(...["a"])`, '...'],
		[`${ORDERS}?.count()`, '?.'],
		[`${ORDERS}.match(/a/)`, '/'],
		[`${ORDERS}.get(\`a\${1}\`)`, '`'],
		[`${ORDERS}.get([1, , 2])`, ',', '1, '],
		[`${ORDERS}.get(10n)`, '10n'],
		[`${ORDERS}.get(010)`, '010'],
		[`${ORDERS}.get("\\1")`, '"\\1"'],
		[`${ORDERS}.insert({ row })`, 'row'],
		[`${ORDERS}.get(ValueProxy.constant((row) => row))`, 'constant'],
		['schemas[shop]', 'shop'],
		['schemas', 'schemas'],
		[`${ORDERS}.run()`, 'run'],
		['schemas.shop.destroyInstance("eu")', 'destroyInstance'],
		[`${ORDERS}.count(); fetch("/api")`, ';'],
	])('refuses %s, naming %s and its place', (text, part, before = '') => {
		expect(problemOf(text)).toEqual({
			kind: 'not_allowed',
			text: part,
			place: {
				line: 1,
				column: text.indexOf(before + part) + before.length + 1,
			},
		})
	})

	it('counts the line of a refused part', () => {
		expect(problemOf(`${ORDERS}\n\t.get(async (row) => 1)`)).toEqual({
			kind: 'not_allowed',
			text: 'async',
			place: { line: 2, column: 7 },
		})
	})

	it.each([
		`${ORDERS}.\\u0063onstructor`,
		`${ORDERS}.get("\\x6")`,
		`${ORDERS}.get("a`,
		`${ORDERS}.get(1))`,
		`${ORDERS}.get(1`,
		`${ORDERS}.`,
	])('takes %s for a syntax error', (text) => {
		expect(problemOf(text)).toMatchObject({ kind: 'syntax' })
	})
})

describe('random query texts', () => {
	const pageObjects = new Set<unknown>([globalThis])
	let canaryReads = 0

	beforeAll(() => {
		for (const { value } of Object.values(
			Object.getOwnPropertyDescriptors(globalThis),
		)) {
			if (isObject(value) || isFunction(value)) pageObjects.add(value)
			if (isFunction(value) && isObject(value.prototype))
				pageObjects.add(value.prototype)
		}
		Object.defineProperty(globalThis, 'canary', {
			configurable: true,
			get: () => (canaryReads += 1),
		})
	})

	afterAll(() => {
		Reflect.deleteProperty(globalThis, 'canary')
	})

	function pageObjectsIn(value: QueryTextValue): unknown[] {
		const held = new Set<unknown>([value])
		for (const holder of held)
			if (isRecord(holder))
				for (const member of Object.values(holder)) held.add(member)
		return [...held].filter((member) => pageObjects.has(member))
	}

	it('never read a name of the page nor hold one of its objects', () => {
		fc.assert(
			fc.property(queryText, (text) => {
				let value: QueryTextValue
				canaryReads = 0
				try {
					value = interpretQuery(text, schemas)
				} catch (error) {
					expect(error).toBeInstanceOf(Error)
				}
				expect(canaryReads).toBe(0)
				expect(pageObjectsIn(value)).toEqual([])
			}),
			{ seed: 20261223, numRuns: 3000 },
		)
	})
})
