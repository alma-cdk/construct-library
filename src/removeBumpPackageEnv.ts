import type { Project } from 'projen';

/**
 * Removes `BUMP_PACKAGE` from the `bump` and `unbump` tasks.
 *
 * projen runs the bump package with `npx` whenever this variable is set. npm
 * then checks the pnpm-only `devEngines` in package.json. Without it, projen
 * runs `commit-and-tag-version` with node from `node_modules`, where pnpm
 * installed it as a devDependency.
 */
export function removeBumpPackageEnv(project: Project): void {
  const tasksJson = project.tryFindObjectFile('.projen/tasks.json');
  for (const task of ['bump', 'unbump']) {
    tasksJson?.addDeletionOverride(`tasks.${task}.env.BUMP_PACKAGE`);
  }
}
