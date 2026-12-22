import { ServiceBusClient, type ServiceBusSender } from "@azure/service-bus";

export class QueuePublisher {
  private client?: ServiceBusClient;
  private discoverySender?: ServiceBusSender;
  private costSender?: ServiceBusSender;

  constructor(
    private readonly params: {
      connectionString?: string;
      discoveryQueue: string;
      costQueue: string;
    },
  ) {}

  private get isEnabled(): boolean {
    return Boolean(this.params.connectionString);
  }

  private ensureClient(): void {
    if (!this.isEnabled) {
      return;
    }

    if (!this.client) {
      this.client = new ServiceBusClient(this.params.connectionString!);
      this.discoverySender = this.client.createSender(this.params.discoveryQueue);
      this.costSender = this.client.createSender(this.params.costQueue);
    }
  }

  async enqueueDiscoveryJob(payload: Record<string, unknown>): Promise<void> {
    if (!this.isEnabled) {
      return;
    }

    this.ensureClient();
    await this.discoverySender!.sendMessages({ body: payload });
  }

  async enqueueCostJob(payload: Record<string, unknown>): Promise<void> {
    if (!this.isEnabled) {
      return;
    }

    this.ensureClient();
    await this.costSender!.sendMessages({ body: payload });
  }

  async close(): Promise<void> {
    await this.discoverySender?.close();
    await this.costSender?.close();
    await this.client?.close();
  }
}
