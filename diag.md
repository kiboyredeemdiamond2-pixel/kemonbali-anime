# Diagnosa Mon Nov 30 03:29:07 UTC 2026

## HTTP status animasu
- https://animasu.love/ -> 200 (105458 bytes)
- https://animasu.love/pencarian/?urutan=update -> 200 (101085 bytes)
- https://animasu.love/anime/kanata-kara/ -> 403 (4547 bytes)

## Cek sintaks sync.js
node:internal/modules/package_json_reader:83
        throw new ERR_INVALID_PACKAGE_CONFIG(
              ^

Error [ERR_INVALID_PACKAGE_CONFIG]: Invalid package config /home/runner/work/kemonbali-anime/kemonbali-anime/package.json while importing /home/runner/work/kemonbali-anime/kemonbali-anime/sync.js. Unexpected token 'e', "ewogICJuYW"... is not valid JSON
    at Object.read (node:internal/modules/package_json_reader:83:15)
    at getPackageScopeConfig (node:internal/modules/esm/package_config:35:45)
    at Object.getFileProtocolModuleFormat [as file:] (node:internal/modules/esm/get_format:122:72)
    at defaultGetFormatWithoutErrors (node:internal/modules/esm/get_format:219:36)
    at defaultResolve (node:internal/modules/esm/resolve:1212:13)
    at checkSyntax (node:internal/main/check_syntax:68:27)
    at node:internal/main/check_syntax:40:25
    at loadESMIfNeeded (node:internal/main/check_syntax:56:3)
    at node:internal/main/check_syntax:40:3 {
  code: 'ERR_INVALID_PACKAGE_CONFIG'
}

Node.js v20.20.2
GAGAL: sintaks error

## Jalankan sync.js
node:internal/modules/package_json_reader:93
        throw error;
        ^

SyntaxError: Error parsing /home/runner/work/kemonbali-anime/kemonbali-anime/package.json: Unexpected token 'e', "ewogICJuYW"... is not valid JSON
    at parse (<anonymous>)
    at read (node:internal/modules/package_json_reader:80:16)
    at readPackage (node:internal/modules/package_json_reader:141:10)
    at readPackageScope (node:internal/modules/package_json_reader:164:19)
    at shouldUseESMLoader (node:internal/modules/run_main:79:15)
    at Function.executeUserEntryPoint [as runMain] (node:internal/modules/run_main:157:24)
    at node:internal/main/run_main_module:28:49 {
  path: '/home/runner/work/kemonbali-anime/kemonbali-anime/package.json'
}

Node.js v20.20.2
exit=0
