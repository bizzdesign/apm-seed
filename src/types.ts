/** Money attributes carry one of these (the SDK's CurrencyCodeType). */
export type Currency = 'EUR' | 'GBP' | 'USD';

/** The three BDCore types APM Seed creates. */
export type SeedType = 'BDCore.Application' | 'BDCore.SoftwareTechnology' | 'BDCore.Capability';

export const SEED_TYPES: readonly SeedType[] = ['BDCore.Application', 'BDCore.SoftwareTechnology', 'BDCore.Capability'];

export const TYPE_LABEL: Record<SeedType, { one: string; many: string }> = {
  'BDCore.Application': { one: 'application', many: 'applications' },
  'BDCore.SoftwareTechnology': { one: 'technology', many: 'technologies' },
  'BDCore.Capability': { one: 'capability', many: 'capabilities' },
};

export interface Item {
  name: string;
  description: string;
}

/**
 * What the source data says about an object, by meaning rather than by
 * attribute: src/values.ts matches it to whatever attributes the environment
 * defines, and makes up a value for every attribute it doesn't cover.
 */
export interface Facts {
  version?: string;
  vendor?: string;
  /** ISO dates: when it went live or started, and its planned or actual end of life. */
  start?: string;
  end?: string;
  shortName?: string;
  strategic?: boolean;
  /** Free text by meaning: development, authentication, architecture, cloud. */
  text?: Partial<Record<string, string>>;
  /** For enum attributes, by meaning (lifecycle, time, deployment, status, category, sourcing, verification): the value names to look for, best first. */
  enums?: Partial<Record<string, string[]>>;
}

export interface SampleObject extends Item {
  /** Names of the capabilities (leaves of the capability model) it enables. */
  capabilities?: string[];
  facts?: Facts;
}

export interface SampleApp extends SampleObject {
  /** Names of the technologies it depends on. */
  techs?: string[];
}

export interface Dataset {
  apps: SampleApp[];
  techs: SampleObject[];
}

export interface CapNode extends Item {
  children?: CapNode[];
}

/** An attribute the environment defines, as far as generating a value needs to know. */
export interface AttrDef {
  id: string;
  name: string;
  type: string;
  currency?: Currency;
  enumValues?: { id: string; name: string }[];
}

export interface CategoryDef {
  id: string;
  name: string;
  attrs: AttrDef[];
}

export type Value =
  | { type: 'enum' | 'string' | 'text'; value: string }
  | { type: 'integer' | 'real'; value: number }
  | { type: 'money'; value: number; currency?: Currency }
  | { type: 'boolean'; value: boolean }
  | { type: 'date'; value: Date };

/** A value read back from the environment, to send back unchanged (any attribute type, references included). */
export interface StoredValue {
  id: string;
  type: string;
  value: unknown;
  currency?: Currency;
}

export interface CategoryValues {
  id: string;
  values: (({ id: string } & Value) | StoredValue)[];
}

/** An object that exists in the environment, with its current values in the categories that were asked for. */
export interface ExistingObject {
  id: string;
  type: SeedType;
  name: string;
  attributes: CategoryValues[];
}

export interface NewObject {
  id: string;
  type: SeedType;
  name: string;
  description: string;
}

export interface AttributeUpdate {
  id: string;
  attributes: CategoryValues[];
}

export type Role = 'enables' | 'dependsOn' | 'isParentOf';

export interface NewRelation {
  id: string;
  roleName: Role;
  sourceObjectId: string;
  targetObjectId: string;
}

export interface Options {
  /** How many of the sample applications (0 to all). */
  applications: number;
  technologies: number;
  portfolio: boolean;
  attributes: boolean;
  owners: boolean;
  /** Owners from the environment's own people instead of the sample names. */
  realPeople: boolean;
  capabilities: boolean;
  appTech: boolean;
}

/** What the environment holds already, read before anything is written. */
export interface Inventory {
  /** Objects per type, for the three seeded types. */
  counts: Record<SeedType, number>;
  /** All BDCore objects, of every type. */
  objects: number;
  relations: number;
  /** Sample names that already exist here, per type (up to a page of examples each), and how many in all. */
  clashes: Record<SeedType, { count: number; examples: string[] }>;
}

export interface Progress {
  done: number;
  total: number;
  step: string;
}

/**
 * Where seeding reads and writes: the signed-in environment (src/seed.ts) or,
 * for `?demo`, an in-memory stand-in (src/demo.ts).
 */
export interface Target {
  /** What to call it, e.g. the connection's name. */
  label: string;
  demo?: boolean;
  /** Counts what's there, and which of these names exist already. */
  inventory(names: Record<SeedType, string[]>): Promise<Inventory>;
  definitions(type: SeedType): Promise<CategoryDef[]>;
  people(): Promise<string[]>;
  /** The objects of this type with one of these names, with their current values in these categories (none when empty). */
  objectsNamed(type: SeedType, names: string[], categoryIds: string[]): Promise<ExistingObject[]>;
  createObjects(objects: NewObject[]): Promise<void>;
  updateObjects(updates: AttributeUpdate[]): Promise<void>;
  createRelations(relations: NewRelation[]): Promise<void>;
  /** Permanently deletes these objects, with their relations and attribute values. */
  deleteObjects(ids: string[]): Promise<void>;
}
