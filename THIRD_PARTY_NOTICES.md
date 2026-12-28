# Third-party notices

`dsh-vless-proxy` does not ship the Xray-core executable in its package. On
first enable or first connectivity test it downloads the unmodified official
release `Xray-core v26.12.22` from
`https://github.com/XTLS/Xray-core/releases/tag/v26.12.22`, normally through
the configured mirror prefix, verifies the release ZIP's pinned SHA-256 digest,
and extracts only the `xray` / `xray.exe` executable into the local DSH cache.

- **Xray-core** — Copyright its contributors; licensed under the
  [Mozilla Public License 2.0](https://www.mozilla.org/MPL/2.0/).
  Source: <https://github.com/XTLS/Xray-core>. The downloaded release archive
  contains the upstream license and notices.
- **undici** — Copyright its contributors; licensed under the MIT License.
  Installed as a normal npm runtime dependency for standards-compatible fetch
  and proxy dispatch.

The plugin is an independent integration and is not affiliated with or
endorsed by the Xray-core project, DeepSeek, or the `gh-proxy.com` mirror.
