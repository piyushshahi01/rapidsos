import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface UserSession {
  id: string;
  name: string;
  email?: string;
  role: string;
  isVerified?: boolean;  // true if signed up with security code
  isDemo?: boolean;      // true if using demo/panic mode (no auth)
  location?: { coordinates: number[] };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private currentUserSubject = new BehaviorSubject<UserSession | null>(null);
  currentUser$ = this.currentUserSubject.asObservable();

  get currentUser(): UserSession | null {
    return this.currentUserSubject.value;
  }

  setUser(user: UserSession): void {
    this.currentUserSubject.next(user);
    localStorage.setItem('rapidsos_user', JSON.stringify(user));
  }

  loadFromStorage(): void {
    const stored = localStorage.getItem('rapidsos_user');
    if (stored) {
      try {
        this.currentUserSubject.next(JSON.parse(stored));
      } catch {}
    }
  }

  logout(): void {
    this.currentUserSubject.next(null);
    localStorage.removeItem('rapidsos_user');
  }

  isLoggedIn(): boolean {
    return this.currentUser !== null;
  }

  /** Checks if user has real auth (not just demo/panic mode) */
  isAuthenticated(): boolean {
    const user = this.currentUser;
    return user !== null && !user.isDemo;
  }

  /** Checks if user is a verified admin/responder (signed up with security code) */
  isVerifiedRole(): boolean {
    const user = this.currentUser;
    return user !== null && user.isVerified === true;
  }
}
