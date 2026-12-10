## [3.0.2](https://github.com/CoCreateJS/notification/compare/v3.0.1...v3.0.2) (2026-12-10)


### Bug Fixes

* update CoCreate dependency ranges ([84d1112](https://github.com/CoCreateJS/notification/commit/84d111208bdcfeae7e9829c9b59d76de973f36d8))

## [3.0.1](https://github.com/CoCreateJS/notification/compare/v3.0.0...v3.0.1) (2026-12-10)


### Bug Fixes

* handle Web Push delivery failures and retries ([604f0aa](https://github.com/CoCreateJS/notification/commit/604f0aab2f9639911d34e1de67758383a68769ed))
* update dependencies and release automation ([82658f5](https://github.com/CoCreateJS/notification/commit/82658f5db8ae600e19616ef8d71c50b8aab9b43b))
* update server payload metadata ([a9d5ad4](https://github.com/CoCreateJS/notification/commit/a9d5ad4938fbe530d43f815e689a38c140b51d03))

# [3.0.0](https://github.com/CoCreateJS/notification/compare/v2.0.3...v3.0.0) (2026-12-04)


* feat!: use camelCase identity fields ([216709f](https://github.com/CoCreateJS/notification/commit/216709f851100e7b15742f003e9f1552338ebbce))


### Bug Fixes

* align CRUD methods with DB namespace ([7aa45b0](https://github.com/CoCreateJS/notification/commit/7aa45b093c5d5838add68753ba539c1053e91b5f))
* **notification:** use platform organizationId ([a5bc9a5](https://github.com/CoCreateJS/notification/commit/a5bc9a5e2e872c5eb2a7f07ebe8da0bfd31a9953))
* register notifications on the server event interface ([380de40](https://github.com/CoCreateJS/notification/commit/380de4071e04599aa9cae97c33a2e95c176e4d73))
* standardize execute database payloads ([366eac9](https://github.com/CoCreateJS/notification/commit/366eac910ff91039fbbe34e46191b4d4feb7aa35))


### Features

* create notifications from client watch subscriptions ([f596ae1](https://github.com/CoCreateJS/notification/commit/f596ae179ced8e8d3e17cab06d8095ee07b6ab08))
* **notification:** unify browser and server notification processing ([190c8c6](https://github.com/CoCreateJS/notification/commit/190c8c674a30f6e55ed9b2a01eced64eb10f4cd4))


### BREAKING CHANGES

* Replace organization_id and user_id contracts with organizationId and userId.

## [2.0.3](https://github.com/CoCreateJS/notification/compare/v2.0.2...v2.0.3) (2026-11-07)


### Bug Fixes

* bump CoCreate dependency versions ([ef6a367](https://github.com/CoCreateJS/notification/commit/ef6a367aadff7f324b36687c2a8a28c11e6ad48f))

## [2.0.2](https://github.com/CoCreateJS/notification/compare/v2.0.1...v2.0.2) (2026-11-07)


### Bug Fixes

* complete unified socket package migration ([dcf91e2](https://github.com/CoCreateJS/notification/commit/dcf91e2c334ac591f2241a78885b513917f742f5))
* route component responses through unified server send ([b3c8dc8](https://github.com/CoCreateJS/notification/commit/b3c8dc85e9ff77ff7faae75e313e372471118828))
* route notification responses through server send ([2d7c40d](https://github.com/CoCreateJS/notification/commit/2d7c40d4dca8a8146eb75717e717541a5121ee32))

## [2.0.1](https://github.com/CoCreateJS/notification/compare/v2.0.0...v2.0.1) (2026-11-05)


### Bug Fixes

* upgrade CoCreate dependencies to v2 ([6958678](https://github.com/CoCreateJS/notification/commit/695867873b76c309afee6519f28764005d03ab9b))

# [2.0.0](https://github.com/CoCreateJS/notification/compare/v1.9.0...v2.0.0) (2026-11-02)


### chore

* record package identity migration as breaking ([b45aab7](https://github.com/CoCreateJS/notification/commit/b45aab7646f3268fab6cf07d08777ec8ee1877cd))


### BREAKING CHANGES

* Consumers must install @cocreate/notification and use the renamed CoCreateJS repository identity; the previous package and repository identities are no longer supported.

# [1.9.0](https://github.com/CoCreateJS/notification/compare/v1.8.2...v1.9.0) (2026-11-02)


### Bug Fixes

* add @cocreate/server dependency to package.json ([9d8157d](https://github.com/CoCreateJS/notification/commit/9d8157d9b4f643183e6a0a55287f021813b8fa15))
* add Deno specific entries to .gitignore ([170af3e](https://github.com/CoCreateJS/notification/commit/170af3e741a130ea9306c5fdd6c66708cff68da7))
* bump [@cocreate](https://github.com/cocreate) dependencies ([aef5f8f](https://github.com/CoCreateJS/notification/commit/aef5f8f96f05d0702bd1a68b9b55d9de37981fab))
* bump [@cocreate](https://github.com/cocreate) package versions ([661919b](https://github.com/CoCreateJS/notification/commit/661919bcf26e8e778e2e0c7ebc144939e0300af3))
* bump versions ([e61483d](https://github.com/CoCreateJS/notification/commit/e61483d2550e90a93b2903660b22054a82378ca3))
* bump versions ([d84b7c5](https://github.com/CoCreateJS/notification/commit/d84b7c5f5ab783b664f57cb16253563b7c9fc1c6))
* bumped dependencies ([f055509](https://github.com/CoCreateJS/notification/commit/f05550974fc57eef2883148883f53da1436bb9d7))
* remove deprecated @cocreate/uuid dependency ([b819a77](https://github.com/CoCreateJS/notification/commit/b819a7735975c98a54df5958100c7b803a72dcbb))
* remove trailing slash from node_modules entry in .gitignore ([e6e7dc4](https://github.com/CoCreateJS/notification/commit/e6e7dc4172c62fecf3aff3afde642427d8897038))
* update git url ([167c2e8](https://github.com/CoCreateJS/notification/commit/167c2e8dbe7d1efecf317f39c2eb6c405bc60929))
* update GitHub Actions to use latest versions and sync package.json description ([bdcafc0](https://github.com/CoCreateJS/notification/commit/bdcafc05575ffea60278b253c0899801230f4c80))
* update VAPID key generation and JWT handling using Universal Security Engine ([d87b101](https://github.com/CoCreateJS/notification/commit/d87b101b6c8453cb3d92d91bb3b941e261fae36f))


### Features

* bump all dependencies ([27474f3](https://github.com/CoCreateJS/notification/commit/27474f37bfa497ffd549112835fb86c7135e6bac))
* bumped all dependency versions ([5124864](https://github.com/CoCreateJS/notification/commit/5124864d0b20d6ed8e090a693ee1bf2974b410fe))
* enhance push notification handling and improve subscription management ([1489c21](https://github.com/CoCreateJS/notification/commit/1489c21bbc8c0e841cc9cce02a02885703ee033b))
* update dependencies and remove unused code in package.json and server.js ([e568171](https://github.com/CoCreateJS/notification/commit/e568171f0e066464cca1c8e47ae0f3a03f0443ab))

## [1.8.2](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.8.1...v1.8.2) (2026-07-19)


### Bug Fixes

* set default branch to main ([2f25bea](https://github.com/CoCreateJS/CoCreate-notification/commit/2f25bea85131436e4233235ad14b72be3cd2914c))

## [1.8.1](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.8.0...v1.8.1) (2026-07-17)


### Bug Fixes

* bump dependencies ([f062c6f](https://github.com/CoCreateJS/CoCreate-notification/commit/f062c6f5ee41b2d6c6d47b10c87d48e18016d980))

# [1.8.0](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.7.3...v1.8.0) (2026-07-17)


### Features

* update automated workflow and release configuration for improved semantic release handling ([f2f5529](https://github.com/CoCreateJS/CoCreate-notification/commit/f2f552996d7dfbee1850c735cf03ea6474da3aae))

## [1.7.3](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.7.2...v1.7.3) (2026-07-14)


### Bug Fixes

* bump package versions ([767dc28](https://github.com/CoCreateJS/CoCreate-notification/commit/767dc286c0294a9ecd6f507f858713f0a21a6b27))
* remove unnecessary console logs in init function for cleaner output ([e4f332b](https://github.com/CoCreateJS/CoCreate-notification/commit/e4f332b84a44a2ec1d012e76b3b43b13307558bc))
* removed post install and add add packages to apprved list ([a415a50](https://github.com/CoCreateJS/CoCreate-notification/commit/a415a50b539d6e9859a2e3a505ce271761a4983a))
* root factory variable Module ([10855b9](https://github.com/CoCreateJS/CoCreate-notification/commit/10855b9873abeb18ce9535d51d2e9c6fc3072db4))
* root factory variable Module ([684db49](https://github.com/CoCreateJS/CoCreate-notification/commit/684db498d8b64cffbb56ee2cf06572a0a9962155))
* semantic version handling ([dd713a1](https://github.com/CoCreateJS/CoCreate-notification/commit/dd713a10695608a5f11022e6dbd7cf1c608ff824))
* update module export to ES6 syntax in release.config.js ([26e4772](https://github.com/CoCreateJS/CoCreate-notification/commit/26e4772710eb2e4399525d51e3e6f095da080ff6))
* update package.json to use ESM and restructure server/client entry points ([5602536](https://github.com/CoCreateJS/CoCreate-notification/commit/56025368a8117af895ad3decba35af72b7f3db52))

## [1.7.2](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.7.1...v1.7.2) (2026-02-04)


### Bug Fixes

* update worklow ([8dc5ee4](https://github.com/CoCreateJS/CoCreate-notification/commit/8dc5ee48c8d09d38e730c0b61fd9866c6c10d32a))

## [1.7.1](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.7.0...v1.7.1) (2025-05-01)


### Bug Fixes

* added css-loader ([7c28146](https://github.com/CoCreateJS/CoCreate-notification/commit/7c281462ea4a690219ab0b2f5f49d12bc4f547b6))
* update [@cocreate](https://github.com/cocreate) dependencies ([e1d91d7](https://github.com/CoCreateJS/CoCreate-notification/commit/e1d91d7334322ee56cdf4429a10b22e01fb20b23))
* update query attributes ([2d1719f](https://github.com/CoCreateJS/CoCreate-notification/commit/2d1719f9cfabf3ad7159d0d4ffe1f3cf917fb548))
* updated cocreate modules versions ([5a4e31b](https://github.com/CoCreateJS/CoCreate-notification/commit/5a4e31b28dc543713e7f3839add03521c9bb2b1e))
* webpack.config and devdependencies ([7855354](https://github.com/CoCreateJS/CoCreate-notification/commit/7855354cbc1dea8b2a2b64ae1f258f90a5a66029))

# [1.7.0](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.6.5...v1.7.0) (2024-11-04)


### Bug Fixes

* event condition ([d2a90da](https://github.com/CoCreateJS/CoCreate-notification/commit/d2a90da5d9d3d865467c036b2275bd5ae54b34e8))
* pretier.config.js and file formating ([d6b5f6f](https://github.com/CoCreateJS/CoCreate-notification/commit/d6b5f6ff70686520a208e67e773378c92e168b36))


### Features

* add prettier.config.js and format files ([941bc61](https://github.com/CoCreateJS/CoCreate-notification/commit/941bc61b941ba421dadee355d5e50365d60a0cf3))
* add prettier.config.js and format files ([df1b112](https://github.com/CoCreateJS/CoCreate-notification/commit/df1b1128d332b83bd8aab498a1144c6f8039b6f3))

## [1.6.5](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.6.4...v1.6.5) (2024-06-23)


### Bug Fixes

* bump dependencies ([a04b598](https://github.com/CoCreateJS/CoCreate-notification/commit/a04b5982ad8afc8da96452a4299d238e961d80cf))

## [1.6.4](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.6.3...v1.6.4) (2024-06-23)


### Bug Fixes

* update dependencies ([898aaf5](https://github.com/CoCreateJS/CoCreate-notification/commit/898aaf5c6c5eb7b25285a419d0633e49d37c28b7))

## [1.6.3](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.6.2...v1.6.3) (2024-06-12)


### Bug Fixes

* bump cocreate dependencies ([089148d](https://github.com/CoCreateJS/CoCreate-notification/commit/089148d37f6641866cb0e79573cad377ee2c3719))
* svg icon class ([7095abc](https://github.com/CoCreateJS/CoCreate-notification/commit/7095abc9708d30638567cd9371b5adf1a7361bec))

## [1.6.2](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.6.1...v1.6.2) (2024-04-29)


### Bug Fixes

* bump cocreate dependencies ([72350c4](https://github.com/CoCreateJS/CoCreate-notification/commit/72350c4120f219787c04090b96dd371d55b6ac16))

## [1.6.1](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.6.0...v1.6.1) (2024-02-05)


### Bug Fixes

* Removed https://cdn.CoCreateJS.com/latest/CoCreate.min.css ([db5ee1e](https://github.com/CoCreateJS/CoCreate-notification/commit/db5ee1e5829f7405c730170734d8c203189be05d))

# [1.6.0](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.5.1...v1.6.0) (2024-01-08)


### Bug Fixes

* applied host to define environment/branch ([2bb6e41](https://github.com/CoCreateJS/CoCreate-notification/commit/2bb6e413827d17a2cf927ee5b8b18da325e7049a))


### Features

* bumped CoCreate dependencies to their latest versions ([b90262a](https://github.com/CoCreateJS/CoCreate-notification/commit/b90262a061b44d0d2a9eb828b7127387b5b3cc21))

## [1.5.1](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.5.0...v1.5.1) (2023-12-05)


### Bug Fixes

* typo ([c784c30](https://github.com/CoCreateJS/CoCreate-notification/commit/c784c30a2de58eb3d3a0001986dbaacecb8abd09))

# [1.5.0](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.4.0...v1.5.0) (2023-11-25)


### Bug Fixes

* update licensing details ([6a94b18](https://github.com/CoCreateJS/CoCreate-notification/commit/6a94b18221048c81c0031e2542be2a232063a385))


### Features

* upgrade dependencies for latest features and fixes ([723e3c6](https://github.com/CoCreateJS/CoCreate-notification/commit/723e3c6632f13268524c863ff58769e92c8d5efa))

# [1.4.0](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.3.0...v1.4.0) (2023-11-25)


### Bug Fixes

* update nav, edit button and css path ([dadd55a](https://github.com/CoCreateJS/CoCreate-notification/commit/dadd55a2f6655adc9052e1c3b5f94d651a8c03e0))


### Features

* upgrade dependencies for latest features and fixes ([6d5a226](https://github.com/CoCreateJS/CoCreate-notification/commit/6d5a2261ca4f55e1e4fd71c6d928323f8e610ac6))

# [1.3.0](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.2.4...v1.3.0) (2023-11-19)


### Features

* update dependecies for th latest features and bug fixes ([4738480](https://github.com/CoCreateJS/CoCreate-notification/commit/4738480c6b5cc3a2c76a9efa33a5d0c390358cb7))

## [1.2.4](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.2.3...v1.2.4) (2023-11-12)


### Bug Fixes

* bump dependencies for latest features ([deef4b5](https://github.com/CoCreateJS/CoCreate-notification/commit/deef4b51cf90690da9824cc5d2e7614ea3fb5f38))

## [1.2.3](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.2.2...v1.2.3) (2023-11-09)


### Bug Fixes

* meta name typo ([302ccb4](https://github.com/CoCreateJS/CoCreate-notification/commit/302ccb4f1e928e1eee1775a1359d9bbbbedd6df7))
* update host ([f031818](https://github.com/CoCreateJS/CoCreate-notification/commit/f031818031eeedd1f34d648b2b7a45d7fda1e5e5))
* updated timestamp to ISO format with UTC timezone ([f5c72fc](https://github.com/CoCreateJS/CoCreate-notification/commit/f5c72fc7f1cebc6382ab11e10e90b4b50d7c25e7))
* updated timestamp to ISO format with UTC timezone ([d997a36](https://github.com/CoCreateJS/CoCreate-notification/commit/d997a3630bf02cc60a5fe9f5f8dc6a184419992f))

## [1.2.2](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.2.1...v1.2.2) (2023-11-03)


### Bug Fixes

* favicon.ico path ([0e403a1](https://github.com/CoCreateJS/CoCreate-notification/commit/0e403a1f08f1bd4aa4e150002514090d50398cb8))
* update dependencies to the lates versions ([cb951cd](https://github.com/CoCreateJS/CoCreate-notification/commit/cb951cdcd704594b0f8a0872b00570e5644bb4fc))
* update method to use object.update etc ([39f2368](https://github.com/CoCreateJS/CoCreate-notification/commit/39f23689808d1a9528187d009f6aef44dd0d0c6c))

## [1.2.1](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.2.0...v1.2.1) (2023-10-25)


### Bug Fixes

* bump dependencies ([04605f3](https://github.com/CoCreateJS/CoCreate-notification/commit/04605f31e5c7fca53c8aa53c403910230b0fe850))

# [1.2.0](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.1.5...v1.2.0) (2023-10-17)


### Features

* addUser() to define the user_id in clients ([94b420e](https://github.com/CoCreateJS/CoCreate-notification/commit/94b420edb17df9d51f6399e474b096b34b185efb))

## [1.1.5](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.1.4...v1.1.5) (2023-10-14)


### Bug Fixes

* bump dependencies ([730f1f1](https://github.com/CoCreateJS/CoCreate-notification/commit/730f1f177e4ecde09e6350e4913885a90f029855))

## [1.1.4](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.1.3...v1.1.4) (2023-10-09)


### Bug Fixes

* bump dependencies ([ca02f97](https://github.com/CoCreateJS/CoCreate-notification/commit/ca02f9721566287efc2f98025a18dbd4241462d0))

## [1.1.3](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.1.2...v1.1.3) (2023-10-09)


### Bug Fixes

* bump dependencies ([26076a8](https://github.com/CoCreateJS/CoCreate-notification/commit/26076a85e0e147d76aa847ed10da5f6283b8fbc9))

## [1.1.2](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.1.1...v1.1.2) (2023-10-09)


### Bug Fixes

* bump dependencies ([777feac](https://github.com/CoCreateJS/CoCreate-notification/commit/777feacdd35236331b6249ce08ff69a8022fd03d))

## [1.1.1](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.1.0...v1.1.1) (2023-10-09)


### Bug Fixes

* bump cocreate dependency versions ([75e0f4a](https://github.com/CoCreateJS/CoCreate-notification/commit/75e0f4afe58d0a829706f31235cab5b7cc3e2a8c))

# [1.1.0](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.0.1...v1.1.0) (2023-10-09)


### Bug Fixes

* generates Vapid keys per client and returns publicKey to client, the public key is used to create a subscription object and return to server ([0267c19](https://github.com/CoCreateJS/CoCreate-notification/commit/0267c1904a6e6d03c73e4c767cb39f26287776d9))


### Features

* Use subscription.endpoint to get the apikey ([5fdb66d](https://github.com/CoCreateJS/CoCreate-notification/commit/5fdb66d52ca996ca096f3c935a75bd98c812a9cc))

## [1.0.1](https://github.com/CoCreateJS/CoCreate-notification/compare/v1.0.0...v1.0.1) (2023-09-24)


### Bug Fixes

* add web-push in order to generate Vapid keys ([cffd320](https://github.com/CoCreateJS/CoCreate-notification/commit/cffd3202b28722cb930b2be18370b1c835c6e2b2))

# 1.0.0 (2023-09-24)


### Features

* Initial Release ([00be8a4](https://github.com/CoCreateJS/CoCreate-notification/commit/00be8a455d321c96dd5d53501ae901b543a7a2cc))
