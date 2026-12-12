# CoCreate-notification

Simple HTML5 & JavaScript component add, update & remove values in element's notification from input, select or js api. Easily configured using HTML5 notification and/or JavaScript API. Take it for a spin in our [playground!](https://CoCreateJS.com/docs/notification)

![minified](https://img.badgesize.io/https://cdn.CoCreateJS.com/notification/latest/CoCreate-notification.min.js?style=flat-square&label=minified&color=orange)
![gzip](https://img.badgesize.io/https://cdn.CoCreateJS.com/notification/latest/CoCreate-notification.min.js?compression=gzip&style=flat-square&label=gzip&color=yellow)
![brotli](https://img.badgesize.io/https://cdn.CoCreateJS.com/notification/latest/CoCreate-notification.min.js?compression=brotli&style=flat-square&label=brotli)
![GitHub latest release](https://img.shields.io/github/v/release/CoCreateJS/notification?style=flat-square)
![License](https://img.shields.io/github/license/CoCreateJS/notification?style=flat-square)
![Hiring](https://img.shields.io/static/v1?style=flat-square&label=&message=Hiring&color=blueviolet)

![CoCreate-notification](https://cdn.CoCreateJS.com/docs/CoCreate-notification.gif)

## Browser and service worker

The browser exports `native`, `push` and `badge` from `@cocreate/notification/client`. The main package resolves to that entry in browser builds and to the server API in Node.js.

```js
import { native, push, badge } from "@cocreate/notification/client";

// Call permission requests from a user interaction.
if (await native.requestPermission() === "granted") {
    await native.show({
        title: "Download complete",
        body: "Your file is ready.",
        data: { url: "/downloads" }
    }, { persistent: true });
}
```

Use `native.show(content, { onClick, onClose })` for a page notification and call `close()` on the returned notification to dismiss it. Persistent notifications can use `actions` and be dismissed with `native.dismiss(tag, registration)`. The worker broadcasts `notification.click` and `notification.close` details to pages. Use `data.url` and `data.actionUrls` for same-origin navigation. Clicking or closing a notification leaves its seen state to the application.

`push` exposes support detection, permission state, subscription lookup, serialization, renewal, synchronization and unsubscription. The existing `notification.subscribe` and `notification.unsubscribe` actions use the CoCreate socket API. The page reconciles existing subscriptions and opt-in state on reconnect, focus and worker changes. Subscription renewal compares the browser's VAPID public key and expiration with the current managed key.

`badge.setBadge(count)`, `badge.clearBadge()` and `badge.refreshBadge(send)` use the browser's Badging API where available. Call `badge.setBadge()` for an attention dot, pass a positive integer for a numeric badge, or pass zero to clear it. Automatic refreshes use the unseen notification count and clear the badge when that count reaches zero. Badging is integrated into this package; a separate `@cocreate/badging` dependency is not required. Pages refresh the authenticated recipient's unseen count after notification CRUD broadcasts, on reconnect and while visible. Received push payloads also carry the count computed at submission time.

### Compose a worker

The shared CoCreate Service Worker build includes these handlers. To compose your own worker, bundle:

```js
import { installNotificationWorker } from "@cocreate/notification/service-worker";
installNotificationWorker(self);
```

Use CoCreate Service Worker to register the bundled script. The notification worker owns display, badge updates, subscription changes and interaction routing. A custom worker can supply `syncSubscription({ subscription, previous })` to synchronize changes through its authenticated transport when no page is open. With the default socket integration, subscription changes reconcile when a connected app page is available. An optional `onInteraction(details)` callback can return `true` to handle navigation itself.

## Server processing

The server calls `await notification.init(server)`. Set the same base `notification.processor` on the deployment's instances to identify the sole processor. Use the designated node's unique `server.id` and its logical worker ID. Workers on every node continue to serve subscription requests. Set `notification.enabled` to `false` to pause processing.

```js
notification: {
    processor: { serverId: "your-server-id", workerId: 1 },
    interval: 300000,
    retention: { seen: 2592000000, unseen: 7776000000 },
    push: { retry: { attempts: 3, delay: 60000, strategy: "exponential" } },
    email: { retry: { attempts: 5, delay: 300000, strategy: "exponential" } },
    sms: { retry: { attempts: 2, delay: 60000, strategy: "fixed" } }
}
```

Initialization reads `server.config.get("notification")`. The designated worker overlays `server.config.query("notification")` before each cycle. Ownership comes from base configuration. To move ownership to another node, stop the existing processor first and then start the replacement. A processing attempt is eligible for recovery two minutes after it was recorded. A timeout or crash after a gateway accepted a request but before CoCreateDB saved the result can lead to another submission.

The processor uses the platform database and organization host mappings to find the `notifications` arrays, including when recipients are offline. Each record represents one object and recipient. It includes `uuid`, `userId`, the activity reference (`execute`, `appId`, `array`, and `object.uuid`), `seen.on`, and `created.on`. A channel is requested by including its object with `status: "pending"`, `attempts: 0`, `on: null`, and `next: null`. Use ISO timestamps for dates. Applications can use server-side creation or create records through CRUD. The application sets the seen state.

Push reads the recipient's saved client subscriptions and uses each subscription's exact VAPID version through KMS. A successful push means the gateway accepted the request. A cycle retains client acceptance state across retries and clears expired subscriptions when the gateway returns 404 or 410. Push payloads carry the notification UUID, any separate object reference, browser presentation properties and the current unseen count. Content records can set presentation fields directly. Reference records can inherit fields from the recipient-authorized app and object. Use `push.presentation` for defaults, `push.apps[appId]` for per-app defaults, and `push.workflow` or `push.apps[appId].workflow` for a trusted server-side presentation workflow. The workflow receives `notificationId`, `reference` and `presentation`, and may return an updated `presentation` object. Set `push.subject` to override the tenant HTTPS URL as the VAPID contact URI, or supply `push.allowedOrigins` to change the default HTTPS origins for FCM, Mozilla, and Apple.

Each enabled delivery handler reads a bounded batch of pending work and due retries. `attempts` is the total number of tries, including the first. `on` is the last attempt or completion date, and `next` is the retry date or recovery deadline. Email and SMS are reserved handler slots and their states stay unchanged during delivery processing. Retention expires outstanding work before removing eligible records in bounded batches. It uses `seen.on` for seen records and `created.on` for unseen records. Set either retention duration to `null` to disable that policy.

### Server-side creation

Call `server.notification.create(activity)` from trusted server code with the organization and host, any available `execute`, `storage`, `database`, `array` and resource UUID (`object.uuid` or `uuid`), and optional actor identities in `userId` and `clientId`. Explicit presentation fields can be supplied alongside the activity reference. The function returns the created records. Clients, users and notifications use the host's database mapping. The activity's storage and database identify the referenced resource. Object UUIDs require an array to authorize the read, and the recipient must be able to read the referenced row.

Set `notification.watch` and `notification.notifyActor` on the organization, user or client record. Watch rules are ORed, fields within a rule are ANDed, and each field accepts any value in its list. Empty rules and empty watch arrays opt out. Configuration merges in organization, user, client order. Arrays replace earlier values in full. Actor notifications require `notifyActor: true`.

Discovery starts from matching values in the client's own watch rules. CoCreateDB selects the clients array using its indexes and evaluates the nested `$elemMatch` as a residual predicate. The exported `matchesWatch(watch, activity)` applies the exact rules after configuration is merged. Clients whose subscriptions come entirely from organization or user preferences can be missed until discovery supports inherited subscriptions.

Trusted server code can pass `{ broadcastOrganizationId: activity.organizationId }` as the second argument. The server checks the actor's `notification.broadcast` permission before discovering clients. This bypasses watch discovery and matching for that organization and host while retaining actor preferences, resource authorization, and delivery eligibility. The creation method is a server API.

Push is available for matching clients with a valid saved subscription unless their resolved configuration disables it. Set `push.delivery` to `"all"` to target every eligible client, or use the default `"any"` to stop after one acceptance. Organization and user preferences select the strategy for a user notification. Client `presentation` or `push.presentation` settings can override presentation for their own push targets. Enable email and SMS through `email.enabled` and `sms.enabled` for user recipients. Their delivery handlers are reserved.

## [Docs & Demo](https://CoCreateJS.com/docs/notification)

For a complete guide and working demo refer to the [doumentation](https://CoCreateJS.com/docs/notification)

## CDN

```html
<script src="https://cdn.CoCreateJS.com/notification/latest/CoCreate-notification.min.js"></script>
```

```html
<script src="https://cdn.CoCreateJS.com/notification/latest/CoCreate-notification.min.css"></script>
```

## NPM

```shell
$ npm i @cocreate/notification
```

## yarn

```shell
$ yarn install @cocreate/notification
```

# Table of Contents

-   [Table of Contents](#table-of-contents)
-   [Announcements](#announcements)
-   [Roadmap](#roadmap)
-   [How to Contribute](#how-to-contribute)
-   [About](#about)
-   [License](#license)

<a name="announcements"></a>

# Announcements

All updates to this library are documented in our [CHANGELOG](https://github.com/CoCreateJS/notification/blob/master/CHANGELOG.md) and [releases](https://github.com/CoCreateJS/notification/releases). You may also subscribe to email for releases and breaking changes.

<a name="roadmap"></a>

# Roadmap

If you are interested in the future direction of this project, please take a look at our open [issues](https://github.com/CoCreateJS/notification/issues) and [pull requests](https://github.com/CoCreateJS/notification/pulls). We would love to hear your feedback.

<a name="about"></a>

# About

CoCreate-notification is guided and supported by the CoCreate Developer Experience Team.

Please Email the Developer Experience Team [here](mailto:develop@CoCreateJS.com) in case of any queries.

CoCreate-notification is maintained and funded by CoCreate. The names and logos for CoCreate are trademarks of CoCreate, LLC.

<a name="contribute"></a>

# How to Contribute

We encourage contribution to our libraries (you might even score some nifty swag), please see our [CONTRIBUTING](https://github.com/CoCreateJS/notification/blob/master/CONTRIBUTING.md) guide for details.

We want this library to be community-driven, and CoCreate led. We need your help to realize this goal. To help make sure we are building the right things in the right order, we ask that you create [issues](https://github.com/CoCreateJS/notification/issues) and [pull requests](https://github.com/CoCreateJS/notification/pulls) or merely upvote or comment on existing issues or pull requests.

We appreciate your continued support, thank you!

<a name="license"></a>

# License

This software is dual-licensed under the GNU Affero General Public License version 3 (AGPLv3) and a commercial license.

-   **Open Source Use**: For open-source projects and non-commercial use, this software is available under the AGPLv3. The AGPLv3 allows you to freely use, modify, and distribute this software, provided that all modifications and derivative works are also licensed under the AGPLv3. For the full license text, see the [LICENSE file](https://github.com/CoCreateJS/notification/blob/master/LICENSE).

-   **Commercial Use**: For-profit companies and individuals intending to use this software for commercial purposes must obtain a commercial license. The commercial license is available when you sign up for an API key on our [website](https://CoCreateJS.com). This license permits proprietary use and modification of the software without the copyleft requirements of the AGPLv3. It is ideal for integrating this software into proprietary commercial products and applications.

If you have not purchased a commercial license and intend to use this software for commercial purposes, you are required to sign up for an API key on our website.
