import { Injectable } from '@angular/core';
import { Subject, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface WSMessage {
  type: string;
  payload: any;
}

@Injectable({ providedIn: 'root' })
export class WebsocketService {
  private socket: WebSocket | null = null;
  private messagesSubject = new Subject<WSMessage>();
  private reconnectInterval = 3000;
  private userId = '';
  private role = '';

  get messages$(): Observable<WSMessage> {
    return this.messagesSubject.asObservable();
  }

  connect(userId: string, role: string): void {
    this.userId = userId;
    this.role = role;
    this.doConnect();
  }

  private doConnect(): void {
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.close();
    }

    const url = `${environment.wsUrl}?userId=${this.userId}&role=${this.role}`;
    this.socket = new WebSocket(url);

    this.socket.onopen = () => {
      console.log('🔌 WebSocket connected');
    };

    this.socket.onmessage = (event) => {
      try {
        const message: WSMessage = JSON.parse(event.data);
        this.messagesSubject.next(message);
      } catch (e) {
        console.error('Failed to parse WS message', e);
      }
    };

    this.socket.onclose = () => {
      console.log('🔌 WebSocket disconnected, reconnecting...');
      if (this.socket) {
        setTimeout(() => this.doConnect(), this.reconnectInterval);
      }
    };

    this.socket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }

  send(message: WSMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.close();
      this.socket = null;
    }
  }
}
