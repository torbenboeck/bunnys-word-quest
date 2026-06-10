// Minimal, dependency-free validator for the JSON Schema (draft 2020-12) SUBSET used
// by spec/oracle/*.schema.json. Deliberately whitelist-based: an unsupported keyword in
// a schema THROWS (instead of being silently ignored), so a schema edit that outgrows
// the subset fails the test suite loudly rather than passing vacuously.
// Node 16 compatible (no structuredClone etc.).

const SUPPORTED_KEYWORDS = new Set([
  // annotations / structure
  "$schema", "$id", "$defs", "$ref", "title", "description",
  // applicators
  "properties", "items", "allOf", "if", "then", "else",
  // validation
  "type", "const", "enum", "required", "additionalProperties",
  "minItems", "maxItems", "minLength", "maxLength", "pattern", "minimum", "maximum"
]);

function isPlainObject(x) {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function deepEqual(a, b) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function resolveRef(root, ref) {
  if (!ref.startsWith("#/")) throw new Error(`schema-validator: unsupported $ref "${ref}" (only local #/ refs)`);
  let node = root;
  for (const raw of ref.slice(2).split("/")) {
    const part = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    node = isPlainObject(node) || Array.isArray(node) ? node[part] : undefined;
    if (node === undefined) throw new Error(`schema-validator: unresolvable $ref "${ref}"`);
  }
  return node;
}

function typeMatches(type, data) {
  switch (type) {
    case "object": return isPlainObject(data);
    case "array": return Array.isArray(data);
    case "string": return typeof data === "string";
    case "integer": return typeof data === "number" && Number.isInteger(data);
    case "number": return typeof data === "number";
    case "boolean": return typeof data === "boolean";
    case "null": return data === null;
    default: throw new Error(`schema-validator: unsupported type "${type}"`);
  }
}

function walk(schema, data, path, root, errors) {
  if (schema === true) return;
  if (schema === false) { errors.push(`${path}: schema is false`); return; }
  if (!isPlainObject(schema)) throw new Error(`schema-validator: schema at ${path} is not an object`);

  for (const k of Object.keys(schema)) {
    if (!SUPPORTED_KEYWORDS.has(k)) {
      throw new Error(`schema-validator: keyword "${k}" (at ${path}) is outside the supported subset — extend tests/lib/schema-validator.mjs`);
    }
  }

  if (schema.$ref) walk(resolveRef(root, schema.$ref), data, path, root, errors);

  if ("const" in schema && !deepEqual(data, schema.const)) {
    errors.push(`${path}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(data)}`);
  }
  if (schema.enum && !schema.enum.some((v) => deepEqual(data, v))) {
    errors.push(`${path}: ${JSON.stringify(data)} not in enum ${JSON.stringify(schema.enum)}`);
  }

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeMatches(t, data))) {
      errors.push(`${path}: expected type ${types.join("|")}, got ${Array.isArray(data) ? "array" : typeof data}`);
      return; // type-specific keywords below would only produce noise
    }
  }

  // Keywords apply by the data's runtime type (JSON Schema semantics): a string
  // keyword on non-string data is simply not applicable, never an error here.
  if (typeof data === "string") {
    const len = [...data].length; // code points, per JSON Schema
    if (schema.minLength != null && len < schema.minLength) errors.push(`${path}: length ${len} < minLength ${schema.minLength}`);
    if (schema.maxLength != null && len > schema.maxLength) errors.push(`${path}: length ${len} > maxLength ${schema.maxLength}`);
    if (schema.pattern != null && !new RegExp(schema.pattern, "u").test(data)) {
      errors.push(`${path}: ${JSON.stringify(data)} does not match pattern ${schema.pattern}`);
    }
  }

  if (typeof data === "number") {
    if (schema.minimum != null && data < schema.minimum) errors.push(`${path}: ${data} < minimum ${schema.minimum}`);
    if (schema.maximum != null && data > schema.maximum) errors.push(`${path}: ${data} > maximum ${schema.maximum}`);
  }

  if (Array.isArray(data)) {
    if (schema.minItems != null && data.length < schema.minItems) errors.push(`${path}: ${data.length} items < minItems ${schema.minItems}`);
    if (schema.maxItems != null && data.length > schema.maxItems) errors.push(`${path}: ${data.length} items > maxItems ${schema.maxItems}`);
    if (schema.items != null) data.forEach((item, i) => walk(schema.items, item, `${path}[${i}]`, root, errors));
  }

  if (isPlainObject(data)) {
    for (const key of schema.required ?? []) {
      if (!(key in data)) errors.push(`${path}: missing required property "${key}"`);
    }
    if (schema.properties) {
      for (const [key, sub] of Object.entries(schema.properties)) {
        if (key in data) walk(sub, data[key], `${path}.${key}`, root, errors);
      }
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(data)) {
        if (!(key in (schema.properties ?? {}))) errors.push(`${path}: unexpected property "${key}"`);
      }
    } else if (schema.additionalProperties !== undefined && schema.additionalProperties !== true) {
      throw new Error(`schema-validator: only boolean additionalProperties supported (at ${path})`);
    }
  }

  if (schema.allOf) schema.allOf.forEach((sub, i) => walk(sub, data, path, root, errors));

  if (schema.if) {
    const condErrors = [];
    walk(schema.if, data, path, root, condErrors);
    const branch = condErrors.length === 0 ? schema.then : schema.else;
    if (branch) walk(branch, data, path, root, errors);
  }
}

/** Validate `data` against `schema`; returns an array of error strings (empty = valid). */
export function validateAgainstSchema(schema, data) {
  const errors = [];
  walk(schema, data, "$", schema, errors);
  return errors;
}
