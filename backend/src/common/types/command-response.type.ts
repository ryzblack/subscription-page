export interface ICommandResponse<T> {
    code?: string;
    isNotFound?: boolean;
    isOk: boolean;
    isTimeout?: boolean;
    message?: string;
    response?: T;
}
