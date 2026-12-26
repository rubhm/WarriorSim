import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Resolve the project's TypeScript aliases without a separate test dependency.
registerHooks({
	resolve(specifier, context, nextResolve) {
		const aliases = { '@core/': '../src/core/', '@modules/': '../src/modules/', '@components/': '../src/components/' };
		for (const [prefix, directory] of Object.entries(aliases)) {
			if (specifier.startsWith(prefix)) specifier = new URL(directory + specifier.slice(prefix.length), import.meta.url).href;
		}
		if ((specifier.startsWith('.') || specifier.startsWith('file:')) && context.parentURL) {
			const resolved = new URL(specifier, context.parentURL);
			if (!/\.[a-z]+$/i.test(resolved.pathname) && existsSync(fileURLToPath(resolved) + '.ts')) {
				return nextResolve(resolved.href + '.ts', context);
			}
		}
		return nextResolve(specifier, context);
	},
});
