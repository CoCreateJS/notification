module.exports = {
    "organizationId": "",
    "key": "",
    "host": "",
    "sources": [
        {
            "array": "files",
            "object": {
                "name": "index.html",
                "path": "/docs/notification",
                "pathname": "/docs/notification/index.html",
                "src": "{{./docs/index.html}}",
                "host": [
                    "*"
                ],
                "directory": "notification",
                "content-type": "{{content-type}}",
                "public": "true"
            }
        }
    ]
};