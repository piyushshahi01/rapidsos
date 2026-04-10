import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { LocationService } from '../../core/services/location.service';

declare const L: any;

@Component({
  selector: 'app-shelters',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './shelters.component.html',
  styleUrl: './shelters.component.css'
})
export class SheltersComponent implements OnInit {
  shelters: any[] = [];
  myBookings: any[] = [];
  selectedShelter: any = null;
  map: any;
  markers: any[] = [];
  loading = false;
  bookingSuccess = '';
  bookingError = '';

  constructor(
    private api: ApiService,
    public auth: AuthService,
    private location: LocationService,
    public router: Router
  ) {}

  ngOnInit(): void {
    this.auth.loadFromStorage();
    this.loadShelters();
    if (this.auth.isAuthenticated()) {
      this.loadMyBookings();
    }
    setTimeout(() => this.initMap(), 100);
  }

  private initMap(): void {
    const el = document.getElementById('shelter-map');
    if (!el) return;

    this.map = L.map('shelter-map').setView([28.6139, 77.2090], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap'
    }).addTo(this.map);
  }

  loadShelters(): void {
    this.api.getShelters().subscribe({
      next: (shelters) => {
        this.shelters = shelters;
        this.plotMarkers();
      },
      error: () => {
        this.shelters = [];
      }
    });
  }

  loadMyBookings(): void {
    if (!this.auth.currentUser) return;
    this.api.getBookingsByUser(this.auth.currentUser.id).subscribe({
      next: (bookings) => { this.myBookings = bookings; },
      error: () => { this.myBookings = []; }
    });
  }

  private plotMarkers(): void {
    if (!this.map) return;
    this.markers.forEach(m => this.map.removeLayer(m));
    this.markers = [];

    this.shelters.forEach(s => {
      if (s.location?.coordinates) {
        const [lng, lat] = s.location.coordinates;
        const available = s.capacity - s.bookedBeds;
        const color = available > 0 ? '#FF6B00' : '#666';

        const icon = L.divIcon({
          className: 'shelter-marker',
          html: `<div style="
            background: ${color};
            color: #fff;
            padding: 4px 10px;
            font-size: 11px;
            font-weight: 800;
            border-radius: 2px;
            white-space: nowrap;
            font-family: monospace;
            transform: skewX(-6deg);
          ">🏠 ${available}/${s.capacity}</div>`,
          iconSize: [80, 24],
          iconAnchor: [40, 12]
        });

        const marker = L.marker([lat, lng], { icon })
          .addTo(this.map)
          .on('click', () => this.selectShelter(s));
        this.markers.push(marker);
      }
    });

    if (this.markers.length > 0) {
      const group = L.featureGroup(this.markers);
      this.map.fitBounds(group.getBounds().pad(0.2));
    }
  }

  selectShelter(shelter: any): void {
    this.selectedShelter = shelter;
    this.bookingSuccess = '';
    this.bookingError = '';
  }

  get availableBeds(): number {
    if (!this.selectedShelter) return 0;
    return this.selectedShelter.capacity - this.selectedShelter.bookedBeds;
  }

  bookBed(): void {
    if (!this.auth.isAuthenticated()) {
      this.router.navigate(['/auth'], { queryParams: { redirect: '/shelters', role: 'user' } });
      return;
    }

    if (!this.selectedShelter || !this.auth.currentUser) return;

    this.loading = true;
    this.bookingError = '';
    this.bookingSuccess = '';

    this.api.bookBed(this.selectedShelter.id, this.auth.currentUser.id, this.auth.currentUser.name).subscribe({
      next: () => {
        this.bookingSuccess = 'Bed booked successfully!';
        this.loading = false;
        this.selectedShelter.bookedBeds++;
        this.loadMyBookings();
        this.plotMarkers();
      },
      error: (err) => {
        this.bookingError = err.error?.error || 'Failed to book bed';
        this.loading = false;
      }
    });
  }

  cancelBooking(bookingId: string): void {
    this.api.cancelBooking(bookingId).subscribe({
      next: () => {
        this.loadMyBookings();
        this.loadShelters();
      }
    });
  }

  goHome(): void {
    this.router.navigate(['/']);
  }
}
