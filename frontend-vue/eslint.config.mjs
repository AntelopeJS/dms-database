import dms from '@antelopejs/dms/eslint-plugin'
import { antelopeNuxtConfig } from '@antelopejs/tooling-configs/eslint'

export default antelopeNuxtConfig({
	typeAware: { tsconfigRootDir: import.meta.dirname },
})
	.prepend({ ignores: ['.dms-types/**'] })
	.append(dms.configs.recommended)
