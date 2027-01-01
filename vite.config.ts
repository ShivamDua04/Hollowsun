import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

/** Which commit a build came from, so bug reports and save files can say. "+" means it had changes not yet committed. */
function build() {
  const git = (cmd: string) => execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  let commit = 'unknown';
  try { commit = git('rev-parse --short HEAD') + (git('status --porcelain --untracked-files=no') ? '+' : ''); } catch { /* not a git checkout, such as a downloaded zip */ }
  return `${commit} ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
}

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  // GitHub Actions names the repository it builds, so a fork's feedback goes to the fork.
  define: { __BUILD__: JSON.stringify(build()), __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY ?? 'ShivamDua04/hollowsun') },
});
