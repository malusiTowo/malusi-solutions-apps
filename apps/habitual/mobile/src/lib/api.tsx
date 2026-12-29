import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from "@apollo/client";
import { SetContextLink } from "@apollo/client/link/context";
import { ApolloProvider } from "@apollo/client/react";
import { useActiveOrgToken, useOrganizationChange } from "@repo/auth/expo";
import { type ReactNode, useState } from "react";
import { clerkConfigured } from "~/lib/auth";

/** Apollo client for Habitual's API. Documents live in `~/lib/queries`. */

const getBaseUrl = () => process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

function makeClient(getToken?: () => Promise<string | null>) {
  const auth = new SetContextLink(async (prevContext) => {
    const token = await getToken?.();
    return {
      headers: {
        ...prevContext.headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };
  });

  return new ApolloClient({
    link: ApolloLink.from([auth, new HttpLink({ uri: `${getBaseUrl()}/api/graphql` })]),
    cache: new InMemoryCache(),
  });
}

export function GraphQLProvider(props: {
  children: ReactNode;
  getToken?: () => Promise<string | null>;
}) {
  const [client] = useState(() => makeClient(props.getToken));
  return <ApolloProvider client={client}>{props.children}</ApolloProvider>;
}

/**
 * The token Clerk returns already carries the active organization, so requests
 * after a switch act for it. What does not follow on its own is Apollo's cache:
 * everything fetched for the previous organization is dropped and refetched.
 */
function AuthedGraphQLProvider({ children }: { children: ReactNode }) {
  const { getToken } = useActiveOrgToken();
  const [client] = useState(() => makeClient(() => getToken()));
  useOrganizationChange(() => {
    void client.resetStore();
  });
  return <ApolloProvider client={client}>{children}</ApolloProvider>;
}

/**
 * Mount this rather than `GraphQLProvider` directly: it attaches Clerk's session
 * token so authenticated fields are reachable from the app. Without it every
 * protected field returns UNAUTHENTICATED.
 *
 * `clerkConfigured` is a module constant, so the branch is stable across renders and
 * hook order never changes.
 */
export function ApiProvider({ children }: { children: ReactNode }) {
  return clerkConfigured ? (
    <AuthedGraphQLProvider>{children}</AuthedGraphQLProvider>
  ) : (
    <GraphQLProvider>{children}</GraphQLProvider>
  );
}
