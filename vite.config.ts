import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
	base: '/WarriorSim/',
	plugins: [react()],
	resolve: {
		tsconfigPaths: true,
	},
	css: {
		preprocessorOptions: {
			scss: {
				additionalData: `@use "/src/variables.scss" as *;`,
			},
		},
	},
});
