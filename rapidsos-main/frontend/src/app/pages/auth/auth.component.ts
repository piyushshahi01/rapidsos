import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { WebsocketService } from '../../core/services/websocket.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.css'
})
export class AuthComponent {
  mode: 'login' | 'signup' = 'login';
  selectedRole = 'user';

  // Form fields
  name = '';
  email = '';
  password = '';
  securityCode = '';

  loading = false;
  error = '';

  // Passed via query param
  redirectTo = '';
  preselectedRole = '';

  constructor(
    public router: Router,
    private api: ApiService,
    private auth: AuthService,
    private ws: WebsocketService
  ) {
    // Check query params for redirect and role
    const params = new URLSearchParams(window.location.search);
    this.redirectTo = params.get('redirect') || '';
    this.preselectedRole = params.get('role') || '';
    if (this.preselectedRole) {
      this.selectedRole = this.preselectedRole;
    }
  }

  get needsSecurityCode(): boolean {
    return this.selectedRole === 'admin' || this.selectedRole === 'responder';
  }

  switchMode(mode: 'login' | 'signup'): void {
    this.mode = mode;
    this.error = '';
  }

  selectRole(role: string): void {
    this.selectedRole = role;
    this.error = '';
  }

  submit(): void {
    this.error = '';

    if (this.mode === 'signup') {
      if (!this.name.trim() || !this.email.trim() || !this.password.trim()) {
        this.error = 'All fields are required';
        return;
      }
      if (this.needsSecurityCode && !this.securityCode.trim()) {
        this.error = 'Security code is required for ' + this.selectedRole;
        return;
      }
      this.doSignup();
    } else {
      if (!this.email.trim() || !this.password.trim()) {
        this.error = 'Email and password are required';
        return;
      }
      this.doLogin();
    }
  }

  private doSignup(): void {
    this.loading = true;
    this.api.signup(this.name.trim(), this.email.trim(), this.password, this.selectedRole, this.securityCode).subscribe({
      next: (user) => {
        this.auth.setUser({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isVerified: true,
          isDemo: false
        });
        this.ws.connect(user.id, user.role);
        this.loading = false;
        this.navigateAfterAuth(user.role);
      },
      error: (err) => {
        this.loading = false;
        this.error = err.error?.error || 'Signup failed. Please try again.';
      }
    });
  }

  private doLogin(): void {
    this.loading = true;
    this.api.login(this.email.trim(), this.password).subscribe({
      next: (user) => {
        this.auth.setUser({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isVerified: user.isVerified,
          isDemo: false
        });
        this.ws.connect(user.id, user.role);
        this.loading = false;
        this.navigateAfterAuth(user.role);
      },
      error: (err) => {
        this.loading = false;
        this.error = err.error?.error || 'Login failed. Invalid credentials.';
      }
    });
  }

  loginDemo(): void {
    this.loading = true;
    this.error = '';
    const demoName = 'Demo User ' + Math.floor(Math.random() * 1000);
    this.api.demoLogin(demoName, this.selectedRole).subscribe({
      next: (user) => {
        this.auth.setUser({
          id: user.id,
          name: user.name,
          role: user.role,
          isVerified: false,
          isDemo: true
        });
        this.ws.connect(user.id, user.role);
        this.loading = false;
        this.navigateAfterAuth(user.role);
      },
      error: (err) => {
        this.loading = false;
        this.error = 'Demo login failed. Is the backend running?';
        console.error('Demo login error:', err);
      }
    });
  }

  private navigateAfterAuth(role: string): void {
    if (this.redirectTo) {
      this.router.navigateByUrl(this.redirectTo);
      return;
    }
    switch (role) {
      case 'user': this.router.navigate(['/user']); break;
      case 'responder': this.router.navigate(['/responder']); break;
      case 'admin': this.router.navigate(['/admin']); break;
      default: this.router.navigate(['/']); break;
    }
  }
}
