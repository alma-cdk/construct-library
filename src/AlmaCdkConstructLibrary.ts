import { awscdk, javascript } from 'projen';
import { UpdateSnapshot } from 'projen/lib/javascript';
import { z } from 'zod';
import {
  DEV_ENGINES,
  JEST_VERSION,
  JSII_VERSION,
  PNPM_VERSION,
  PROJEN_COMMAND,
  TYPESCRIPT_VERSION,
} from './constants';
import { NodeConfig } from './NodeConfig';
import { buildPnpmWorkspaceYamlOptions } from './pnpmWorkspaceSettings';
import { buildReleaseBranches } from './releaseBranches';
import { removeBumpPackageEnv } from './removeBumpPackageEnv';
import {
  almaCdkConstructLibraryOptionsSchema,
  type AlmaCdkConstructLibraryOptions,
} from './schemas/almaCdkConstructLibraryOptions';
import { parsePackageName } from './schemas/name';
import { SonarCloudReportWorkflow } from './SonarCloudReportWorkflow';
import { uniqueKeywordsCaseInsensitive } from './uniqueKeywordsCaseInsensitive';

export type { AlmaCdkConstructLibraryOptions } from './schemas/almaCdkConstructLibraryOptions';

const DEFAULT_KEYWORDS = ['cdk', 'aws-cdk', 'awscdk', 'aws'] as const;
const PRETTIER_IGNORE_PATTERNS = [
  '.github/**/*',
  '.projen/**/*',
  '.vscode/**/*',
  'coverage/**/*',
  'dist/**/*',
  '/*.*',
  '!.projenrc.ts',
] as const;
const DEFAULT_GITIGNORE_PATTERNS = [
  '.DS_Store',
  '/examples/**/cdk.context.json',
  '/examples/**/node_modules',
  '/examples/**/cdk.out',
  '/examples/**/.git',
  'TODO.md',
  '.scannerwork/',
  '**/*.drawio.bkp',
  '**/*.afdesign~lock~',
] as const;

type ValidatedOptions = z.infer<typeof almaCdkConstructLibraryOptionsSchema>;

function buildKeywords(keywords: readonly string[]): string[] {
  return uniqueKeywordsCaseInsensitive([...DEFAULT_KEYWORDS, ...keywords]);
}

function toPythonModuleSegment(value: string): string {
  return value.replace(/-/g, '_');
}

function buildPublishToPypiOptions(name: string) {
  const { scope, packageName } = parsePackageName(name);
  const packagePath = scope == null ? [packageName] : [scope, packageName];

  return {
    distName: packagePath.join('.'),
    module: packagePath.map(toPythonModuleSegment).join('.'),
    trustedPublishing: true,
  };
}

function buildPublishToGoOptions(repositoryUrl: string) {
  return {
    moduleName: `${repositoryUrl.replace('https://', '').replace('.git', '')}-go`,
  };
}

function buildAwsCdkConstructLibraryOptions(
  validatedOptions: ValidatedOptions,
): awscdk.AwsCdkConstructLibraryOptions {
  const {
    golang,
    python,
    pnpmSettings,
    releaseBranches,
    ...awsCdkConstructLibraryOptions
  } = validatedOptions;

  return {
    ...awsCdkConstructLibraryOptions,
    releaseBranches: buildReleaseBranches(
      validatedOptions.majorVersion,
      releaseBranches,
    ),
    // Package manager & projen
    projenCommand: PROJEN_COMMAND,
    authorOrganization: true,
    defaultReleaseBranch: 'main',
    packageManager: javascript.NodePackageManager.PNPM,
    pnpmVersion: PNPM_VERSION,
    devEngines: DEV_ENGINES,
    pnpmOptions: {
      workspaceYamlOptions: buildPnpmWorkspaceYamlOptions(pnpmSettings),
    },
    npmAccess: javascript.NpmAccess.PUBLIC,
    npmTrustedPublishing: true,
    projenrcTs: true,
    jsiiVersion: JSII_VERSION,
    keywords: buildKeywords(validatedOptions.keywords),
    jestOptions: {
      jestVersion: JEST_VERSION,
      updateSnapshot: UpdateSnapshot.NEVER,
    },
    // Code quality (Prettier)
    prettier: true,
    prettierOptions: {
      ignoreFileOptions: {
        ignorePatterns: [...PRETTIER_IGNORE_PATTERNS],
      },
    },
    // Publishing
    publishToPypi: python
      ? buildPublishToPypiOptions(validatedOptions.name)
      : undefined,
    publishToGo: golang
      ? buildPublishToGoOptions(validatedOptions.repositoryUrl)
      : undefined,
    // Git & dev
    gitignore: [...DEFAULT_GITIGNORE_PATTERNS],
    tsconfigDev: {
      include: ['AlmaCdkConstructLibrary/**/*.ts'],
    },
  };
}

export class AlmaCdkConstructLibrary extends awscdk.AwsCdkConstructLibrary {
  public readonly workflowNodeVersion: string;

  constructor(options: AlmaCdkConstructLibraryOptions) {
    const validatedOptions =
      almaCdkConstructLibraryOptionsSchema.parse(options);
    super(buildAwsCdkConstructLibraryOptions(validatedOptions));

    this.workflowNodeVersion = validatedOptions.workflowNodeVersion;

    this.addDevDeps('@alma-cdk/construct-library'); // Self-assignment required for the dependency not to be removed by Projen
    this.addDevDeps(`typescript@${TYPESCRIPT_VERSION}`); // Defaults to very old typescript@4.9

    this.addTask('format', {
      exec: 'prettier --write .',
    });

    new SonarCloudReportWorkflow(this, {
      repositoryUrl: validatedOptions.repositoryUrl,
      sonarProjectPropertiesExtraLines:
        validatedOptions.sonarProjectPropertiesExtraLines,
    });

    new NodeConfig(this, {
      workflowNodeVersion: validatedOptions.workflowNodeVersion,
    });

    removeBumpPackageEnv(this);
  }
}
