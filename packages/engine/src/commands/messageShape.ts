/** What a field of a message must hold: a kind of value, or one of a list of strings. */
type FieldKind = 'integer' | 'number' | 'string' | 'boolean' | readonly string[];

/** A field that may be left out, as well as holding what its kind says. */
export interface OptionalField<TKind extends FieldKind> {
    optional: TKind;
}

type FieldSpec = FieldKind | OptionalField<FieldKind>;

type ValueOf<TKind> = TKind extends 'integer' | 'number' ? number
    : TKind extends 'string' ? string
        : TKind extends 'boolean' ? boolean
            : TKind extends readonly (infer TValue)[] ? TValue
                : never;

type RequiredKeys<TShape> = { [K in keyof TShape]: TShape[K] extends OptionalField<FieldKind> ? never : K }[keyof TShape];
type OptionalKeys<TShape> = Exclude<keyof TShape, RequiredKeys<TShape>>;

/** The message a shape describes. */
export type MessageOf<TShape extends Record<string, FieldSpec>>
    = & { [K in RequiredKeys<TShape>]: ValueOf<TShape[K]> }
        & { [K in OptionalKeys<TShape>]?: TShape[K] extends OptionalField<infer TKind> ? ValueOf<TKind> : never };

/** Marks a field of a message as one that may be left out. */
export function optional<const TKind extends FieldKind>(kind: TKind): OptionalField<TKind> {
    return { optional: kind };
}

function fieldMatches(kind: FieldKind, value: unknown): boolean {
    switch (kind) {
        case 'integer': return Number.isInteger(value);
        case 'number': return typeof value === 'number' && Number.isFinite(value);
        case 'string': return typeof value === 'string';
        case 'boolean': return typeof value === 'boolean';
        default: return typeof value === 'string' && kind.includes(value);
    }
}

/**
 * Checks that a message, which comes from a client and so could hold anything, has the fields it should.
 * Fields it has beyond those are ignored.
 */
export function shape<const TShape extends Record<string, FieldSpec>>(spec: TShape): (message: unknown) => message is MessageOf<TShape> {
    return (message: unknown): message is MessageOf<TShape> => {
        if (typeof message !== 'object' || message === null) {
            return false;
        }

        return Object.entries(spec).every(([key, field]) => {
            const value = (message as Record<string, unknown>)[key];

            if (typeof field === 'object' && 'optional' in field) {
                return value === undefined || fieldMatches(field.optional, value);
            }

            return fieldMatches(field, value);
        });
    };
}

/** For a message whose content doesn't matter, if it has any. */
export function anyMessage(_message: unknown): _message is unknown {
    return true;
}
