# Security policy

## Supported versions

Only the latest version on the `master` branch (and the live site built from it) is supported.

## Reporting a vulnerability

Please report privately, not in a public issue:

- GitHub: [report a vulnerability](https://github.com/guilyx/quaternion2euler/security/advisories/new) from the Security tab, or
- email erwin.lejeune15@gmail.com with "security" in the subject.

You should get a reply within 7 days. Once a fix is out, you'll be credited unless you'd rather not be.

## Scope

This is a static site with no server, accounts or stored data. All input stays in your browser;
the only state is the URL hash, which you choose to share. Relevant reports include script
injection through the URL hash or pasted input, and vulnerable dependencies that reach the
shipped bundle.
