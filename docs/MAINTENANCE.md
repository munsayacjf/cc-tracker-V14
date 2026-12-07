# V15 Maintenance & Release Workflow

This document is the operating guide for the V15 React tracker after the `v15.0.0` stable release.

## Release baseline

- Stable tag: `v15.0.0`
- Stable source branch: `react-migration`
- Development branch: `develop`
- V14 legacy branch: `main` (keep unchanged as the fallback/reference)

Treat the `v15.0.0` tag as an immutable checkpoint. Do not move or recreate it.

## Branch workflow

1. Start new work from the latest `develop` branch.
2. Keep changes focused; use a short-lived feature branch for larger changes.
3. Test the changed flow and the regression checklist below.
4. Merge completed work back into `develop`.
5. When a release is ready, merge `develop` into `react-migration` through a pull request.
6. Publish a new GitHub Release from `react-migration` and create a new tag.

Do not develop directly on the `v15.0.0` tag. Keep `main` separate from V15.

## Versioning

- Patch (for example, `v15.0.1`): fixes that do not change expected behavior or require user action.
- Minor (for example, `v15.1.0`): backward-compatible features or improvements.
- Major (for example, `v16.0.0`): breaking changes, data migrations, or significant architecture changes.

Never overwrite an existing release tag.

## Encrypted data backup routine

The tracker contains personal financial data. Backups must be created from inside the app using its supported encrypted export/backup flow.

- Before any release, schema change, encryption change, or significant data operation: export an encrypted backup.
- During normal use: make an encrypted backup at least weekly, and after substantial purchase/payment updates.
- Keep at least two recent backup copies in separate locations (for example, local storage plus a trusted private cloud location).
- Keep the backup password/recovery material separate from the backup file. Never commit backup files, encryption keys, passwords, or personal tracker data to this repository.
- After exporting, confirm the file exists and has a plausible non-zero size.
- Periodically verify restore using a separate test browser/profile or a safe test copy. Do not test restore over the only live tracker copy.
- After restoring, verify cards, purchases, payment status, installments, and statement history before relying on the restored data.

This repository cannot automatically export the browser's encrypted tracker data. The export remains a deliberate user action inside the app.

## Regression checklist

Before merging release-bound changes, verify the relevant flows:

- Navigation: all five bottom navigation destinations and Add action.
- Dashboard: due this month, upcoming payments, calendar month navigation.
- Payments: bills, installments, Mark Paid, schedules, statement history, archive.
- Analytics: spending insights, categories, monthly/yearly period navigation.
- Profile: settings, account details, quick-access routing.
- Sync/encryption: login, unlock, paired-device sync, edits across devices, offline recovery.
- Mobile: small-screen layout, modals, safe areas, bottom navigation.
- Backup: encrypted export and restore verification.

For any change affecting calculations, persistence, encryption, sync, or data migration, test both the normal path and a recovery/error path.

## Issue and maintenance tracking

Use GitHub Issues for reproducible bugs and follow-up work. Include:
- app version and browser/device;
- exact steps to reproduce;
- expected vs actual result;
- whether the issue affects data, calculations, encryption, or sync;
- screenshots or sanitized console errors (never include financial records, keys, or passwords).

Prioritize data integrity, security, encryption, sync, and calculation defects over cosmetic changes. Avoid feature work that risks the stable tracker without a clear user benefit.
