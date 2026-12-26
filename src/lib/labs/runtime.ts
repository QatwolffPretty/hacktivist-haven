// Provider contract only. There is deliberately no execution adapter, shell or external endpoint.
export type RuntimeState = 'REQUESTED'|'PROVISIONING'|'READY'|'RUNNING'|'STOPPING'|'STOPPED'|'EXPIRED'|'FAILED';
export type RuntimeRequest = Readonly<{attemptId:string; learnerId:string; templateId:string; ttlSeconds:number}>;
export interface IsolatedRuntimeProvider {
 readonly kind:'ISOLATED';
 provision(request:RuntimeRequest):Promise<{instanceId:string;state:RuntimeState;expiresAt:string}>;
 stop(instanceId:string):Promise<void>;
}
export function runtimeAvailability(): {available:false;reason:string} {
 return {available:false,reason:'Interactive runtime not configured. No commands or external targets are executed.'};
}
