import { Observable } from './observable';

export function shared<T>(key: string, initialValue?: T): Observable<T>;
