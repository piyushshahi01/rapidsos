import { Component, AfterViewInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { WebsocketService } from '../../core/services/websocket.service';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css'
})
export class LandingComponent implements AfterViewInit, OnDestroy {
  showPanicModal = false;
  panicDescription = '';
  panicLoading = false;
  panicSuccess = false;

  private observer: IntersectionObserver | null = null;

  constructor(
    private router: Router,
    private api: ApiService,
    private auth: AuthService,
    private ws: WebsocketService
  ) {}

  ngAfterViewInit(): void {
    // Scroll animation observer
    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -60px 0px' }
    );

    document.querySelectorAll('.scroll-reveal, .scroll-reveal-left, .scroll-reveal-right, .scroll-reveal-scale').forEach(el => {
      this.observer?.observe(el);
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  // ─── Panic Button (NO AUTH NEEDED) ───
  openPanic(): void {
    this.showPanicModal = true;
    this.panicSuccess = false;
    this.panicDescription = '';
  }

  closePanic(): void {
    this.showPanicModal = false;
    this.panicDescription = '';
  }

  submitPanic(): void {
    this.panicLoading = true;

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const reportData = {
            description: this.panicDescription || 'PANIC BUTTON - Emergency help needed!',
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            reporterName: 'Anonymous User',
          };

          this.api.createReport(reportData).subscribe({
            next: () => {
              this.panicLoading = false;
              this.panicSuccess = true;
            },
            error: () => {
              this.panicLoading = false;
              alert('Failed to send emergency. Is the backend running?');
            }
          });
        },
        () => {
          const reportData = {
            description: this.panicDescription || 'PANIC BUTTON - Emergency help needed!',
            latitude: 28.6139,
            longitude: 77.2090,
            reporterName: 'Anonymous User',
          };
          this.api.createReport(reportData).subscribe({
            next: () => {
              this.panicLoading = false;
              this.panicSuccess = true;
            },
            error: () => {
              this.panicLoading = false;
              alert('Failed to send emergency. Is the backend running?');
            }
          });
        }
      );
    }
  }

  // ─── Auth Redirects ───
  goToAuth(role: string): void {
    this.router.navigate(['/auth'], { queryParams: { role } });
  }

  goToShelters(): void {
    if (this.auth.isAuthenticated()) {
      this.router.navigate(['/user']);
    } else {
      this.router.navigate(['/auth'], { queryParams: { redirect: '/user', role: 'user' } });
    }
  }

  goToTrack(): void {
    if (this.auth.isAuthenticated()) {
      this.router.navigate(['/user']);
    } else {
      this.router.navigate(['/auth'], { queryParams: { redirect: '/user', role: 'user' } });
    }
  }
}
