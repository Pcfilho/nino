/**
 * Gerador de arquivos do boilerplate (`pnpm gen`).
 *
 * Ferramenta de DEV: vive em TODO app gerado (sobrevive ao self-destruct do wizard).
 * Cada gerador segue as convenções do projeto: alias `@/`, NativeWind (`className` + `cn`),
 * `testID` kebab-case, strings em pt-BR e barrels `export {}` vazios.
 *
 * Uso:
 *   pnpm gen screen      -> src/screens/<Name>/{index,components/index,hooks/index}
 *   pnpm gen component   -> src/components/ui/<Name>.tsx (+ barrel)
 *   pnpm gen store       -> src/stores/use<Name>Store.ts
 *   pnpm gen query       -> src/hooks/queries/use<Name>.ts
 *   pnpm gen schema      -> src/schemas/<name>.ts
 *   pnpm gen api         -> src/app/api/<name>+api.ts (+ server/modules/<name>/*)
 *   pnpm gen feature     -> schema + query + screen para o mesmo nome
 */

const T = 'scripts/generators';

/** Prompt padrão de `name`, reutilizado por todos os geradores. */
const namePrompt = {
  type: 'input',
  name: 'name',
  message: 'Nome (ex: UserProfile):',
  validate: (value) => (String(value).trim().length > 0 ? true : 'Informe um nome.'),
};

/** Ações que criam a tela `src/screens/<Name>/{index,components,hooks}`. */
function screenActions() {
  return [
    {
      type: 'add',
      path: 'src/screens/{{pascalCase name}}/index.tsx',
      templateFile: `${T}/screen.index.tsx.hbs`,
    },
    {
      type: 'add',
      path: 'src/screens/{{pascalCase name}}/components/index.ts',
      templateFile: `${T}/barrel.ts.hbs`,
    },
    {
      type: 'add',
      path: 'src/screens/{{pascalCase name}}/hooks/index.ts',
      templateFile: `${T}/barrel.ts.hbs`,
    },
  ];
}

/** Ações que criam o componente de UI e atualizam o barrel. */
function componentActions() {
  return [
    {
      type: 'add',
      path: 'src/components/ui/{{pascalCase name}}.tsx',
      templateFile: `${T}/component.tsx.hbs`,
    },
    {
      type: 'append',
      path: 'src/components/ui/index.ts',
      // Sem `pattern`: o plop anexa ao final do arquivo (após a última linha).
      template: "export { {{pascalCase name}}, type {{pascalCase name}}Props } from './{{pascalCase name}}';",
    },
  ];
}

/** Ação da store Zustand. */
function storeActions() {
  return [
    {
      type: 'add',
      path: 'src/stores/use{{pascalCase name}}Store.ts',
      templateFile: `${T}/store.ts.hbs`,
    },
  ];
}

/** Ação do hook de React Query. */
function queryActions() {
  return [
    {
      type: 'add',
      path: 'src/hooks/queries/use{{pascalCase name}}.ts',
      templateFile: `${T}/query.ts.hbs`,
    },
  ];
}

/** Ação do schema Zod. */
function schemaActions() {
  return [
    {
      type: 'add',
      path: 'src/schemas/{{camelCase name}}.ts',
      templateFile: `${T}/schema.ts.hbs`,
    },
  ];
}

/** Ações da API route + camada de servidor (schema/service/routes). */
function apiActions() {
  return [
    {
      type: 'add',
      path: 'src/app/api/{{dashCase name}}+api.ts',
      templateFile: `${T}/api.route.ts.hbs`,
    },
    {
      type: 'add',
      path: 'src/server/modules/{{camelCase name}}/{{camelCase name}}.schema.ts',
      templateFile: `${T}/api.schema.ts.hbs`,
    },
    {
      type: 'add',
      path: 'src/server/modules/{{camelCase name}}/{{camelCase name}}.service.ts',
      templateFile: `${T}/api.service.ts.hbs`,
    },
    {
      type: 'add',
      path: 'src/server/modules/{{camelCase name}}/{{camelCase name}}.routes.ts',
      templateFile: `${T}/api.routes.ts.hbs`,
    },
  ];
}

export default function (plop) {
  plop.setGenerator('screen', {
    description: 'Tela: src/screens/<Name>/{index, components, hooks}',
    prompts: [namePrompt],
    actions: screenActions(),
  });

  plop.setGenerator('component', {
    description: 'Componente de UI (NativeWind + cn) + export no barrel',
    prompts: [namePrompt],
    actions: componentActions(),
  });

  plop.setGenerator('store', {
    description: 'Store Zustand: src/stores/use<Name>Store.ts',
    prompts: [namePrompt],
    actions: storeActions(),
  });

  plop.setGenerator('query', {
    description: 'Hook React Query: src/hooks/queries/use<Name>.ts',
    prompts: [namePrompt],
    actions: queryActions(),
  });

  plop.setGenerator('schema', {
    description: 'Schema Zod: src/schemas/<name>.ts',
    prompts: [namePrompt],
    actions: schemaActions(),
  });

  plop.setGenerator('api', {
    description: 'API route + server module (schema/service/routes)',
    prompts: [namePrompt],
    actions: apiActions(),
  });

  plop.setGenerator('feature', {
    description: 'Feature completa: schema + query + screen para o mesmo nome',
    prompts: [namePrompt],
    actions: [...schemaActions(), ...queryActions(), ...screenActions()],
  });
}
