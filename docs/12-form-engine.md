# InsuraNex — Dynamic Form Engine

**Status:** Phase 4 foundation  
**Related:** [02-configuration-engine.md](./02-configuration-engine.md), [11-experience-engine.md](./11-experience-engine.md)

## Model

Forms are `configuration_items` with `component_type = FORM`.  
Versioning, lifecycle, checksum, and immutability reuse the Configuration Engine (`configuration_versions`).

Form schema (machine-readable) lives in `configuration_versions.payload`:

```text
Form Schema v1
├── sections[]
│    ├── code, labelKey, order
│    └── fields[] (placements)
│         ├── fieldCode → Field Definition
│         ├── order, required, readOnly, visible
│         ├── validation overrides
│         ├── visibilityCondition
│         └── requiredCondition
```

Field definitions remain in the Field Library. Forms **reference** them; they do not duplicate base definitions.

## Safe UI conditions

Operators: `eq`, `neq`, `in`, `not_in`, `empty`, `not_empty`.  
No arbitrary JavaScript execution from configuration.

## Runtime

`@insuranex/form-engine` resolves visibility/requiredness and validates values.  
`@insuranex/form-engine/react` `DynamicForm` is the single renderer used by Studio preview and runtime demos.

Labels resolve via Experience Engine translation keys / field translation maps — never `if (locale === …)` in field components.
