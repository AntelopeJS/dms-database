import { builtinEnvironments, type Environment } from 'vitest/runtime'

/**
 * Node, with modules compiled for the browser: a component a test mounts has
 * the event handlers that a server-render compile leaves out.
 */
const clientTransform: Environment = {
	...builtinEnvironments.node,
	name: 'client-transform',
	viteEnvironment: 'client',
}

export default clientTransform
