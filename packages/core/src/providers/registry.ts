import type { ProviderDefinition, ProviderId } from "@threat-hound/contracts";
import { azureProviderDefinition } from "./azure.js";
import { cloudflareProviderDefinition } from "./cloudflare/cloudflare-provider.js";
import { oktaProviderDefinition } from "./okta.js";

export type RegistryResult<T> =
  | { readonly success: true; readonly data: T }
  | { readonly success: false; readonly error: string };

export class ProviderRegistry {
  readonly #providers = new Map<ProviderId, ProviderDefinition>();
  #frozen = false;

  registerProvider(definition: ProviderDefinition): RegistryResult<void> {
    if (this.#frozen) {
      return { success: false, error: "Registry is frozen: no new providers may be registered after initialization" };
    }

    if (this.#providers.has(definition.id)) {
      return { success: false, error: `Provider '${definition.id}' is already registered` };
    }

    this.#providers.set(definition.id, definition);
    return { success: true, data: undefined };
  }

  getProvider(id: ProviderId): RegistryResult<ProviderDefinition> {
    const provider = this.#providers.get(id);
    if (provider === undefined) {
      return { success: false, error: `Provider '${id}' is not registered` };
    }

    return { success: true, data: provider };
  }

  listProviders(): readonly ProviderDefinition[] {
    return Array.from(this.#providers.values());
  }

  hasProvider(id: ProviderId): boolean {
    return this.#providers.has(id);
  }

  freeze(): void {
    this.#frozen = true;
  }

  get isFrozen(): boolean {
    return this.#frozen;
  }
}

export function createProviderRegistry(): ProviderRegistry {
  return new ProviderRegistry();
}

export function createDefaultProviderRegistry(): ProviderRegistry {
  const registry = new ProviderRegistry();
  registry.registerProvider(azureProviderDefinition);
  registry.registerProvider(cloudflareProviderDefinition);
  registry.registerProvider(oktaProviderDefinition);
  registry.freeze();
  return registry;
}
