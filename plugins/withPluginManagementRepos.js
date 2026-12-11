const { withSettingsGradle } = require("expo/config-plugins");

/**
 * expo-face-liveness-for-aws-amplify inserta en settings.gradle un
 * `pluginManagement { repositories { mavenCentral() } ... }`. Declarar
 * cualquier repositorio ahí reemplaza los de Gradle por defecto, y sin
 * gradlePluginPortal()/google() el build no resuelve los plugins de Android.
 * Este mod agrega los que falten al bloque existente (o lo crea), es
 * idempotente y no depende del orden de los plugins: si corriera antes que el
 * de liveness, Gradle suma ambos bloques `repositories`.
 */

const REPOSITORIES = ["gradlePluginPortal()", "google()"];

function blockEnd(contents, openBrace) {
  let depth = 0;
  for (let i = openBrace; i < contents.length; i++) {
    if (contents[i] === "{") depth++;
    if (contents[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

function addPluginManagementRepos(contents) {
  const start = contents.search(/pluginManagement\s*\{/);
  if (start === -1) return contents;
  const open = contents.indexOf("{", start);
  const end = blockEnd(contents, open);
  if (end === -1) return contents;
  const body = contents.slice(open + 1, end);
  const repos = /repositories\s*\{/.exec(body);
  if (!repos) {
    const block = `\n  repositories {\n${REPOSITORIES.map((r) => `    ${r}\n`).join("")}  }`;
    return contents.slice(0, open + 1) + block + contents.slice(open + 1);
  }
  const reposOpen = open + 1 + repos.index + repos[0].length - 1;
  const reposBody = contents.slice(reposOpen + 1, blockEnd(contents, reposOpen));
  const missing = REPOSITORIES.filter((r) => !reposBody.includes(r));
  if (missing.length === 0) return contents;
  const lines = missing.map((r) => `\n    ${r}`).join("");
  return contents.slice(0, reposOpen + 1) + lines + contents.slice(reposOpen + 1);
}

module.exports = function withPluginManagementRepos(config) {
  return withSettingsGradle(config, (config) => {
    config.modResults.contents = addPluginManagementRepos(config.modResults.contents);
    return config;
  });
};
