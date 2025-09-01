const {
    defineConfig,
} = require("eslint/config");

const globals = require("globals");
const babelParser = require("@babel/eslint-parser");
const js = require("@eslint/js");

const {
    FlatCompat,
} = require("@eslint/eslintrc");

const compat = new FlatCompat({
    baseDirectory: __dirname,
    recommendedConfig: js.configs.recommended,
    allConfig: js.configs.all
});


module.exports = defineConfig([{
    languageOptions: {
        globals: {
            ...globals.browser,
            ...globals.jest,
            ...globals.node,
        },

        parser: babelParser,
        ecmaVersion: 2016,
        sourceType: "module",

        parserOptions: {
            allowImportExportEverywhere: true,
            requireConfigFile: false,
        },
    },

    //extends: ["eslint:recommended"],

    rules: {
        "linebreak-style": ["error", "unix"],
        quotes: ["error", "single"],
        semi: ["error", "always"],
        indent: "off",
        curly: "error",
        complexity: ["error", 8],
        "consistent-return": "error",
        "no-eval": "error",
        "no-implicit-globals": "error",

        "no-magic-numbers": ["error", {
            ignore: [1, 0, -1],
        }],

        "no-var": "error",
    },
}]);
