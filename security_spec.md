# Security Specification — Almacén de Refacciones

## 1. Data Invariants
1. Every document in `sparePartsRequests`, `serviceOrders`, and `servicePhotos` must carry `ownerId == request.auth.uid` on creation and must keep `ownerId` and `createdAt` immutable on updates.
2. Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) may read, list, create, update, or delete their own records.
3. All `list` queries enforce `resource.data.ownerId == request.auth.uid` on the rule side (no client delegation).
4. Document IDs are strictly validated via `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
5. Strict key validation (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) prevents shadow fields.
6. Every string field enforces `.size()` bounds matching `firebase-blueprint.json`.
7. Timestamps (`createdAt`, `updatedAt`) must match `request.time`.
8. Terminal states (`Entregada`/`Cancelada` on `sparePartsRequests`, `Cerrada`/`No Realizada` on `serviceOrders`) block any further `update` mutations.
9. Every `servicePhotos` document must reference a `serviceId` that exists or is created atomically in the same batch (`exists` or `existsAfter`), and `dataUrl` is capped at 250,000 bytes.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Create**: Creating a `sparePartsRequests` doc with `request.auth == null`.
2. **Unverified Email Write**: Creating a `sparePartsRequests` doc where `request.auth.token.email_verified == false`.
3. **Identity Spoofing**: Creating a `sparePartsRequests` doc with `ownerId: "victim-uid"` different from `request.auth.uid`.
4. **Shadow Field Injection**: Creating a `sparePartsRequests` doc with extra ghost field `isApproved: true`.
5. **Client Timestamp Forgery**: Creating a `serviceOrders` doc with a backdated `createdAt` not equal to `request.time`.
6. **ID Poisoning**: Creating a document at `/sparePartsRequests/bad$id!with*invalid` or ID > 128 chars.
7. **Resource Exhaustion (1MB String)**: Creating a `serviceOrders` doc with `actividad` > 400 chars or `servicePhotos.dataUrl` > 250,000 chars.
8. **Blanket List Scraping**: Running `list` on `/sparePartsRequests` without `where('ownerId', '==', uid)`.
9. **Cross-User Read**: Reading another user's `serviceOrders` or `servicePhotos` document.
10. **Immutable Field Tampering**: Updating `ownerId` or `createdAt` on an existing `sparePartsRequests` doc.
11. **Terminal State Bypass**: Updating a `sparePartsRequests` doc whose existing `estatus` is `'Entregada'` or `'Cancelada'`, or a `serviceOrders` doc whose existing `estatus` is `'Cerrada'` or `'No Realizada'`.
12. **Orphaned Service Photo**: Creating a `servicePhotos` doc whose `serviceId` does not exist in `serviceOrders` (neither before nor after batch commit).
