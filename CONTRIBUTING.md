# Contributing

Thanks for helping. This is a small project, so the process is light.

## Setup

You need Node 22 (`.nvmrc` pins it; `nvm use` picks it up).

```bash
git clone https://github.com/guilyx/quaternion2euler
cd quaternion2euler
npm ci
npm run dev
```

## Making a change

1. Open an issue first for anything bigger than a small fix, so we can agree on the approach.
2. Branch from `master`: `fix/short-name`, `feat/short-name` or `docs/short-name`.
3. Keep the math in `src/math/` free of DOM code, and cover any logic change with a test in `tests/`.
4. Run the full check before you push:

   ```bash
   npm run check   # typecheck, lint, format check, tests
   npm run build
   ```

   `npm run format` fixes formatting.

5. Open a pull request and fill in the template.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat: add Rodrigues export`,
`fix: handle w < 0 in axis-angle`, `docs: ...`, `chore: ...`, `test: ...`.

## Pull request checklist

- `npm run check` passes and CI is green
- New behaviour has tests
- UI changes are checked in light and dark themes, at desktop and phone width
- README and CHANGELOG are updated when behaviour changes

## Reporting bugs and ideas

Use the [bug report](https://github.com/guilyx/quaternion2euler/issues/new?template=bug_report.yml) or
[feature request](https://github.com/guilyx/quaternion2euler/issues/new?template=feature_request.yml) forms.
For a wrong conversion, include the page URL: it holds the full state.

Security issues go through [SECURITY.md](SECURITY.md), not public issues.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
