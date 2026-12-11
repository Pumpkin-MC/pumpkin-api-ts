/// <reference path="./bindings/index.d.ts" />

import {
  Command,
  CommandSender,
  CommandSuggestions,
  ConsumedArgs,
  SuggestionRequest,
} from "pumpkin:plugin/command@0.2.0";
import { Context } from "pumpkin:plugin/context@0.2.0";
import { Event, EventType, EventPriority } from "pumpkin:plugin/event@0.2.0";
import { IpcMessage, PluginId } from "pumpkin:plugin/ipc@0.2.0";
import { PluginMetadata } from "pumpkin:plugin/metadata@0.2.0";
import * as scheduler from "pumpkin:plugin/scheduler@0.2.0";
import { Server } from "pumpkin:plugin/server@0.2.0";
import {
  ChunkBuffer,
  Entity,
  GenerationPhase,
} from "pumpkin:plugin/world@0.2.0";

type Awaitable<T> = T | Promise<T>;

export type EventHandler = (srv: Server, evt: Event) => Awaitable<void>;
export type CommandHandler = (
  sender: CommandSender,
  srv: Server,
  args: ConsumedArgs,
) => Awaitable<number>;
export type CommandSuggestionHandler = (
  sender: CommandSender,
  srv: Server,
  request: SuggestionRequest,
) => Awaitable<CommandSuggestions>;
export type TaskHandler = (srv: Server) => Awaitable<void>;
export interface AiGoal {
  canStart: (server: Server, entity: Entity) => Awaitable<boolean>;
  shouldContinue: (server: Server, entity: Entity) => Awaitable<boolean>;
  start: (server: Server, entity: Entity) => Awaitable<void>;
  tick: (server: Server, entity: Entity) => Awaitable<void>;
  stop: (server: Server, entity: Entity) => Awaitable<void>;
}
export type ChunkGenerator = (
  phase: GenerationPhase,
  chunk: ChunkBuffer,
) => Awaitable<void>;

let pluginInstance: Plugin | null = null;
const eventHandlers = new Map<number, EventHandler>();
const commandHandlers = new Map<number, CommandHandler>();
const commandSuggestionHandlers = new Map<number, CommandSuggestionHandler>();
const taskHandlers = new Map<number, TaskHandler>();
const generators = new Map<number, ChunkGenerator>();
const aiGoals = new Map<number, AiGoal>();
let nextHandlerId = 0;

function getNextHandlerId(): number {
  return nextHandlerId++;
}

export abstract class Plugin {
  private pendingEvents: Array<{
    eventType: EventType;
    handler: EventHandler;
    priority: EventPriority;
    blocking: boolean;
  }> = [];

  abstract metadata(): PluginMetadata;

  onLoad(ctx: Context): Awaitable<void> {
    for (const { eventType, handler, priority, blocking } of this
      .pendingEvents) {
      this.registerEvent(ctx, eventType, handler, priority, blocking);
    }
  }

  onUnload(_ctx: Context): Awaitable<void> {}

  handleIpcMessage(
    sender: PluginId,
    message: IpcMessage,
  ): Awaitable<IpcMessage> {
    throw "This plugin cannot recieve messages";
  }

  registerEvent(
    ctx: Context,
    eventType: EventType,
    handler: EventHandler,
    priority: EventPriority = "normal",
    blocking: boolean = true,
  ): void {
    const handlerId = getNextHandlerId();
    eventHandlers.set(handlerId, handler);
    ctx.registerEvent(handlerId, eventType, priority, blocking);
  }

  async registerCommand(
    ctx: Context,
    cmd: Command,
    handler: CommandHandler,
    permission: string = "",
  ): Promise<void> {
    const handlerId = getNextHandlerId();
    commandHandlers.set(handlerId, handler);
    cmd.executeWithHandlerId(handlerId);
    await ctx.registerCommand(cmd, permission);
  }

  registerCommandSuggestionHandler(handler: CommandSuggestionHandler): number {
    const handlerId = getNextHandlerId();
    commandSuggestionHandlers.set(handlerId, handler);
    return handlerId;
  }

  scheduleDelayedTask(
    delayTicks: number | bigint,
    handler: TaskHandler,
  ): number {
    const handlerId = getNextHandlerId();
    taskHandlers.set(handlerId, handler);
    return scheduler.scheduleDelayedTask(handlerId, BigInt(delayTicks));
  }

  scheduleRepeatingTask(
    delayTicks: number | bigint,
    periodTicks: number | bigint,
    handler: TaskHandler,
  ): number {
    const handlerId = getNextHandlerId();
    taskHandlers.set(handlerId, handler);
    return scheduler.scheduleRepeatingTask(
      handlerId,
      BigInt(delayTicks),
      BigInt(periodTicks),
    );
  }

  registerAiGoal(goal: AiGoal): number {
    const aiGoalId = getNextHandlerId();
    aiGoals.set(aiGoalId, goal);
    return aiGoalId;
  }

  registerChunkGenerator(generator: ChunkGenerator): number {
    const generatorId = getNextHandlerId();
    generators.set(generatorId, generator);
    return generatorId;
  }
}

export function registerPlugin(plugin: Plugin): void {
  pluginInstance = plugin;
}

// Exports for the WIT world
export function initPlugin(): void {}

export async function onLoad(ctx: Context): Promise<void> {
  if (pluginInstance) {
    await pluginInstance.onLoad(ctx);
  }
}

export async function onUnload(ctx: Context): Promise<void> {
  if (pluginInstance) {
    await pluginInstance.onUnload(ctx);
  }
}

export async function handleEvent(
  eventId: number,
  srv: Server,
  evt: Event,
): Promise<void> {
  const handler = eventHandlers.get(eventId);
  if (handler) {
    await handler(srv, evt);
  }
}

export async function handleCommand(
  commandId: number,
  sender: CommandSender,
  srv: Server,
  args: ConsumedArgs,
): Promise<number> {
  const handler = commandHandlers.get(commandId);
  if (handler) {
    return await handler(sender, srv, args);
  }
  throw new Error(`No handler for command ID ${commandId}`);
}

export async function handleCommandSuggestion(
  handlerId: number,
  sender: CommandSender,
  srv: Server,
  request: SuggestionRequest,
): Promise<CommandSuggestions> {
  const handler = commandSuggestionHandlers.get(handlerId);
  if (handler) {
    return await handler(sender, srv, request);
  }
  throw new Error(`No command suggestion handler registered for ID ${handler}`);
}

export async function handleTask(
  handlerId: number,
  srv: Server,
): Promise<void> {
  const handler = taskHandlers.get(handlerId);
  if (handler) {
    await handler(srv);
  }
}

export async function handleIpcMessage(
  sender: PluginId,
  message: IpcMessage,
): Promise<IpcMessage> {
  if (pluginInstance) {
    return await pluginInstance.handleIpcMessage(sender, message);
  }
  throw new Error("No plugin instance available?");
}

export async function handleAiGoalCanStart(
  goalId: number,
  server: Server,
  entity: Entity,
): Promise<boolean> {
  const aiGoal = aiGoals.get(goalId);
  if (aiGoal) {
    return await aiGoal.canStart(server, entity);
  }
  throw new Error(`No AI goal registered for ID ${goalId}`);
}

export async function handleAiGoalShouldContinue(
  goalId: number,
  server: Server,
  entity: Entity,
): Promise<boolean> {
  const aiGoal = aiGoals.get(goalId);
  if (aiGoal) {
    return await aiGoal.shouldContinue(server, entity);
  }
  throw new Error(`No AI goal registered for ID ${goalId}`);
}

export async function handleAiGoalStart(
  goalId: number,
  server: Server,
  entity: Entity,
): Promise<void> {
  const aiGoal = aiGoals.get(goalId);
  if (aiGoal) {
    await aiGoal.start(server, entity);
    return;
  }
  throw new Error(`No AI goal registered for ID ${goalId}`);
}

export async function handleAiGoalTick(
  goalId: number,
  server: Server,
  entity: Entity,
): Promise<void> {
  const aiGoal = aiGoals.get(goalId);
  if (aiGoal) {
    await aiGoal.tick(server, entity);
    return;
  }
  throw new Error(`No AI goal registered for ID ${goalId}`);
}

export async function handleAiGoalStop(
  goalId: number,
  server: Server,
  entity: Entity,
): Promise<void> {
  const aiGoal = aiGoals.get(goalId);
  if (aiGoal) {
    await aiGoal.stop(server, entity);
    return;
  }
  throw new Error(`No AI goal registered for ID ${goalId}`);
}

export async function handleGeneratePhase(
  generatorId: number,
  phase: GenerationPhase,
  chunk: ChunkBuffer,
): Promise<void> {
  const generator = generators.get(generatorId);
  if (generator) {
    await generator(phase, chunk);
    return;
  }
  throw new Error(`No generator registered for ID ${generatorId}`);
}

export const metadata = {
  getMetadata(): PluginMetadata {
    if (pluginInstance) {
      return pluginInstance.metadata();
    }
    return {
      name: "unknown",
      version: "0.0.0",
      authors: [],
      description: "No metadata",
      dependencies: [],
      permissions: [],
    };
  },
};

export const common = {};
