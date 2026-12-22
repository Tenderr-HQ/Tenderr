const expo = require("eslint-config-expo/flat");
module.exports = [...expo, { ignores: [".audit-python/**","dist/**", ".expo/**"] }];
