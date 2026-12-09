/**
 * A API é ESM ("type": "module", exigido pelo NestJS 12) e, em ESM, o Jest
 * não injeta o objeto `jest` como global — só via `import.meta.jest`.
 * Este setup o expõe de novo como global para que os specs sigam usando
 * `jest.fn()`/`jest.Mock` com os tipos de `@types/jest`.
 */
const meta = import.meta as ImportMeta & { jest: unknown };
(globalThis as { jest?: unknown }).jest = meta.jest;
