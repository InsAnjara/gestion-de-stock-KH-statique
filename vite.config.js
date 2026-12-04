import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' : le build (dist/) peut être servi depuis n'importe quel sous-dossier d'un hébergement statique.
export default defineConfig({ plugins: [react()], base: './' });
