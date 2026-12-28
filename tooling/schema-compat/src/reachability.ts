import {
  getNamedType,
  isInputObjectType,
  isInterfaceType,
  isObjectType,
  isUnionType,
  type GraphQLNamedType,
  type GraphQLSchema,
  type GraphQLUnionType,
} from "graphql";

/**
 * Every named type a client operation can mention, directly or as a fragment type
 * condition. Changes inside any other type cannot affect a client, so only those
 * are safe to downgrade.
 *
 * Starts from the root operation types and the arguments of every directive.
 * Executable directives (`@include`, a custom `@cached(policy: CachePolicy)` on
 * `FIELD`) take their arguments from client operations. Type-system directives are
 * included too, failing closed rather than splitting hairs over locations. From
 * there it follows field and argument types, input fields, union members, and, in
 * both directions, interface implementations: a client can spread `... on Node`
 * inside any reachable object implementing `Node`, and `... on SearchResult`
 * inside any reachable member of that union, even when no field returns them.
 *
 * Inspector's own `getReachableTypes` follows only roots, fields, arguments,
 * union members and interface → implementation.
 */
export function reachableTypes(schema: GraphQLSchema): ReadonlySet<string> {
  const unionsContaining = new Map<string, GraphQLUnionType[]>();
  for (const type of Object.values(schema.getTypeMap())) {
    if (!isUnionType(type)) continue;
    for (const member of type.getTypes()) {
      unionsContaining.set(member.name, [...(unionsContaining.get(member.name) ?? []), type]);
    }
  }

  const reachable = new Set<string>();
  const pending: GraphQLNamedType[] = [];
  const reach = (type: GraphQLNamedType | null | undefined): void => {
    if (type == null || reachable.has(type.name)) return;
    reachable.add(type.name);
    pending.push(type);
  };

  reach(schema.getQueryType());
  reach(schema.getMutationType());
  reach(schema.getSubscriptionType());
  for (const directive of schema.getDirectives()) {
    for (const arg of directive.args) reach(getNamedType(arg.type));
  }

  for (let type = pending.pop(); type !== undefined; type = pending.pop()) {
    if (isObjectType(type) || isInterfaceType(type)) {
      for (const field of Object.values(type.getFields())) {
        reach(getNamedType(field.type));
        for (const arg of field.args) reach(getNamedType(arg.type));
      }
      for (const iface of type.getInterfaces()) reach(iface);
    }
    if (isInterfaceType(type)) {
      const { objects, interfaces } = schema.getImplementations(type);
      for (const implementation of [...objects, ...interfaces]) reach(implementation);
    }
    if (isObjectType(type)) {
      for (const union of unionsContaining.get(type.name) ?? []) reach(union);
    }
    if (isUnionType(type)) {
      for (const member of type.getTypes()) reach(member);
    }
    if (isInputObjectType(type)) {
      for (const field of Object.values(type.getFields())) reach(getNamedType(field.type));
    }
  }
  return reachable;
}
