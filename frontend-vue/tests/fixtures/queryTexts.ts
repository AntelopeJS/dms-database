import fc from 'fast-check'

const TABLE = 'schemas.shop.instance().table("orders")'

const NAMES = [
	'key',
	'eq',
	'filter',
	'map',
	'do',
	'slice',
	'table',
	'instance',
	'shop',
	'constant',
	'canary',
	'constructor',
	'__proto__',
	'prototype',
	'call',
	'apply',
	'bind',
	'stage',
	'stages',
	'callfunc',
	'build',
	'valueOf',
	'toString',
	'then',
	'arguments',
	'caller',
]

const ATOMS = [
	TABLE,
	`${TABLE}.get("a")`,
	'schemas',
	'schemas.shop',
	'ValueProxy',
	'row',
	'row.key("status")',
	'CROSS_INSTANCE',
	'undefined',
	'null',
	'1',
	'"a"',
	'"constructor"',
	'"canary()"',
	'"return canary"',
	'[]',
	'({})',
	'canary',
	'globalThis',
	'Function',
	'Object',
	'Reflect',
	'this',
	'eval',
	'Schema',
	'Table',
	'/a/',
	'``',
]

export const queryText = fc
	.letrec<{ part: string; accepted: string }>((tie) => {
		const name = fc.constantFrom(...NAMES)
		const either = fc.oneof(
			{ weight: 3, arbitrary: tie('accepted') },
			tie('part'),
		)
		return {
			accepted: fc.oneof(
				{ maxDepth: 4, withCrossShrink: true },
				fc.constantFrom('1', '"a"', 'null', 'row', 'row.key("status")', TABLE),
				fc.tuple(either, either).map(([a, b]) => `[${a}, ${b}]`),
				fc.tuple(name, either).map(([key, a]) => `({ "${key}": ${a} })`),
				either.map((a) => `row.key("total").eq(${a})`),
				either.map((a) => `${TABLE}.filter((row) => ${a})`),
				either.map((a) => `${TABLE}.get(${a})`),
				fc.tuple(name, either).map(([key, a]) => `${TABLE}.${key}(${a})`),
				either.map((a) => `ValueProxy.constant(${a})`),
			),
			part: fc.oneof(
				{ maxDepth: 4, withCrossShrink: true },
				{ weight: 2, arbitrary: fc.constantFrom(...ATOMS) },
				{ weight: 2, arbitrary: fc.constant('canary') },
				fc.tuple(either, name).map(([a, key]) => `(${a}).${key}`),
				fc.tuple(either, name).map(([a, key]) => `(${a})["${key}"]`),
				fc.tuple(either, name).map(([a, key]) => `(${a})?.${key}`),
				fc.tuple(either, either).map(([a, b]) => `(${a})[${b}]`),
				fc.tuple(either, either).map(([a, b]) => `(${a})(${b})`),
				fc.tuple(either, name).map(([a, key]) => `(${a}).${key}("canary()")()`),
				fc.tuple(either, either).map(([a, b]) => `new (${a})(${b})`),
				fc.tuple(either, either).map(([a, b]) => `((row) => ${a})(${b})`),
				fc.tuple(name, either).map(([key, a]) => `(({ ${key}: row }) => ${a})`),
				fc.tuple(either, either).map(([a, b]) => `(${a}) + (${b})`),
				fc.tuple(either, either).map(([a, b]) => `(${a}) || (${b})`),
				fc.tuple(name, either).map(([key, a]) => `({ ${key}: ${a} })`),
				fc.tuple(either, either).map(([a, b]) => `({ [${a}]: ${b} })`),
				either.map((a) => `(row) => { return ${a} }`),
				either.map((a) => `(function () { return ${a} })()`),
				either.map((a) => `\`\${${a}}\``),
				either.map((a) => `(${a})\`canary()\``),
				either.map((a) => `[...(${a})]`),
			),
		}
	})
	.accepted.map((body) => `${TABLE}.filter((row) => ${body})`)
