import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { LocationService } from '../../core/services/location.service';
import { AudioService } from '../../core/services/audio.service';
import { WebsocketService } from '../../core/services/websocket.service';
import { Subscription, firstValueFrom } from 'rxjs';
import * as L from 'leaflet';

@Component({
  selector: 'app-user-panel',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './user-panel.component.html',
  styleUrl: './user-panel.component.css'
})
export class UserPanelComponent implements OnInit, OnDestroy {
  activeTab: 'report' | 'track' | 'shelters' = 'report';
  user: any;

  // Report form
  description = '';
  imageFile: File | null = null;
  imagePreview: string | null = null;
  audioBlob: Blob | null = null;
  userLat = 0;
  userLng = 0;
  locationLoading = true;
  submitting = false;
  submitSuccess = false;

  // Audio
  isRecording = false;
  audioUrl: string | null = null;

  // Map
  private map: L.Map | null = null;
  private userMarker: L.Marker | null = null;

  // Track
  myReports: any[] = [];
  loadingReports = false;

  // Live tracking map
  activeTrackReport: any = null;
  private trackMap: L.Map | null = null;
  private trackUserMarker: L.Marker | null = null;
  private trackResponderMarker: L.Marker | null = null;
  private trackLine: L.Polyline | null = null;

  private wsSub: Subscription | null = null;
  private posSub: Subscription | null = null;

  // Shelters
  shelters: any[] = [];
  selectedShelter: any = null;
  myBookings: any[] = [];
  private shelterMap: L.Map | null = null;
  private shelterMarkers: L.Marker[] = [];
  bookingLoading = false;
  bookingSuccess = '';
  bookingError = '';

  constructor(
    private api: ApiService,
    private auth: AuthService,
    private location: LocationService,
    private audio: AudioService,
    private ws: WebsocketService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.auth.loadFromStorage();
    this.user = this.auth.currentUser;
    if (!this.user) {
      this.router.navigate(['/auth'], { queryParams: { redirect: '/user', role: 'user' } });
      return;
    }

    this.ws.connect(this.user.id, this.user.role);

    // Get GPS location
    this.location.getCurrentPosition().then(pos => {
      this.userLat = pos.lat;
      this.userLng = pos.lng;
      this.locationLoading = false;
      this.initMap();
    }).catch(() => {
      // Default location (Delhi)
      this.userLat = 28.6139;
      this.userLng = 77.2090;
      this.locationLoading = false;
      this.initMap();
    });

    // Listen for WebSocket updates
    this.wsSub = this.ws.messages$.subscribe(msg => {
      if (msg.type === 'STATUS_UPDATE') {
        this.loadMyReports();
      }
      if (msg.type === 'RESPONDER_LOCATION' && this.activeTrackReport) {
        const payload = msg.payload;
        // Verify it matches the responder
        if (this.activeTrackReport.assignedResponder === payload.userId || !payload.userId) {
          this.updateTrackMapLive(payload.lat, payload.lng);
        }
      }
    });

    // Continuously emit user location if active track report exists
    this.posSub = this.location.position$.subscribe(pos => {
      if (pos) {
        this.userLat = pos.lat;
        this.userLng = pos.lng;
        this.updateTrackMapLive(null, null); // update my end of the map line

        if (this.activeTrackReport && this.activeTrackReport.assignedResponder) {
          this.ws.send({
            type: 'LOCATION_UPDATE',
            payload: {
              targetUserId: this.activeTrackReport.assignedResponder,
              userId: this.user.id,
              lat: pos.lat,
              lng: pos.lng
            }
          });
        }
      }
    });

    // Start location tracking for real-time mode
    this.location.watchPosition();

    this.loadMyReports();
    this.loadShelters();
    this.loadMyBookings();
  }

  ngOnDestroy(): void {
    this.wsSub?.unsubscribe();
    this.posSub?.unsubscribe();
    this.location.stopWatching();
    this.map?.remove();
    this.trackMap?.remove();
    this.shelterMap?.remove();
  }

  switchTab(tab: 'report' | 'track' | 'shelters'): void {
    this.activeTab = tab;
    if (tab === 'track') {
      this.loadMyReports();
      setTimeout(() => this.initTrackMap(), 100);
    }
    if (tab === 'report') {
      setTimeout(() => this.initMap(), 100);
    }
    if (tab === 'shelters') {
      this.loadShelters();
      setTimeout(() => this.initShelterMap(), 200);
    }
  }

  // ─── Map ───
  private initMap(): void {
    if (this.map) this.map.remove();
    const container = document.getElementById('report-map');
    if (!container) return;

    this.map = L.map('report-map').setView([this.userLat, this.userLng], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(this.map);

    const redIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="width:20px;height:20px;background:#e63946;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>',
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });

    this.userMarker = L.marker([this.userLat, this.userLng], { icon: redIcon, draggable: true })
      .addTo(this.map)
      .bindPopup('Your Location (drag to adjust)');

    this.userMarker.on('dragend', () => {
      const pos = this.userMarker!.getLatLng();
      this.userLat = pos.lat;
      this.userLng = pos.lng;
    });
  }

  // ─── Live Track Map ───
  private initTrackMap(): void {
    if (this.trackMap) this.trackMap.remove();
    this.trackMap = null;

    if (!this.activeTrackReport || this.activeTab !== 'track') return;

    const container = document.getElementById('user-track-map');
    if (!container) return;

    this.trackMap = L.map('user-track-map').setView([this.userLat, this.userLng], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(this.trackMap);

    const redIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="width:18px;height:18px;background:#e63946;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>',
      iconSize: [18, 18], iconAnchor: [9, 9]
    });
    const blueIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="width:22px;height:22px;background:#118ab2;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>',
      iconSize: [22, 22], iconAnchor: [11, 11]
    });

    this.trackUserMarker = L.marker([this.userLat, this.userLng], { icon: redIcon }).addTo(this.trackMap).bindPopup('You');
    // Init responder at user location until first WS ping
    this.trackResponderMarker = L.marker([this.userLat, this.userLng], { icon: blueIcon }).addTo(this.trackMap).bindPopup('Responder');
    
    this.trackLine = L.polyline([[this.userLat, this.userLng], [this.userLat, this.userLng]], {
      color: '#118ab2', weight: 4, dashArray: '10, 10'
    }).addTo(this.trackMap);
  }

  private updateTrackMapLive(responderLat: number | null, responderLng: number | null): void {
    if (!this.trackMap || !this.trackResponderMarker || !this.activeTrackReport) return;
    
    if (this.trackUserMarker) {
      this.trackUserMarker.setLatLng([this.userLat, this.userLng]);
    }

    // Preserve previous responder location if only updating user pos
    const currRespLat = responderLat ?? this.trackResponderMarker.getLatLng().lat;
    const currRespLng = responderLng ?? this.trackResponderMarker.getLatLng().lng;
    
    if (responderLat !== null && responderLng !== null) {
      this.trackResponderMarker.setLatLng([responderLat, responderLng]);
    }

    if (this.trackLine) {
      this.trackLine.setLatLngs([[this.userLat, this.userLng], [currRespLat, currRespLng]]);
    }
  }

  getTrackDistance(): string {
    if (!this.trackResponderMarker) return 'Calculating...';
    const pos = this.trackResponderMarker.getLatLng();
    // If responder marker hasn't moved yet, dist is 0, just return calculating
    if (pos.lat === this.userLat && pos.lng === this.userLng) return 'Calculating...';
    
    const d = this.location.getDistance(this.userLat, this.userLng, pos.lat, pos.lng);
    return d < 1 ? `${(d * 1000).toFixed(0)}m` : `${d.toFixed(1)}km`;
  }

  // ─── Image Upload ───
  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.imageFile = input.files[0];
      const reader = new FileReader();
      reader.onload = (e) => this.imagePreview = e.target?.result as string;
      reader.readAsDataURL(this.imageFile);
    }
  }

  removeImage(): void {
    this.imageFile = null;
    this.imagePreview = null;
  }

  // ─── Audio Recording ───
  async toggleRecording(): Promise<void> {
    if (this.isRecording) {
      this.audioBlob = await this.audio.stopRecording();
      this.audioUrl = URL.createObjectURL(this.audioBlob);
      this.isRecording = false;
    } else {
      await this.audio.startRecording();
      this.isRecording = true;
      this.audioUrl = null;
    }
  }

  removeAudio(): void {
    this.audioBlob = null;
    this.audioUrl = null;
  }

  // ─── Submit Report ───
  async submitReport(): Promise<void> {
    if (!this.description.trim()) return;
    this.submitting = true;

    let imageUrl = '';
    let audioUrl = '';

    // Upload image
    if (this.imageFile) {
      try {
        const res: any = await firstValueFrom(this.api.uploadImage(this.imageFile));
        imageUrl = res.url;
      } catch (e) { console.error('Image upload failed', e); }
    }

    // Upload audio
    if (this.audioBlob) {
      try {
        const res: any = await firstValueFrom(this.api.uploadAudio(this.audioBlob));
        audioUrl = res.url;
      } catch (e) { console.error('Audio upload failed', e); }
    }

    const reportData = {
      description: this.description,
      latitude: this.userLat,
      longitude: this.userLng,
      reporterId: this.user.id,
      reporterName: this.user.name,
      imageUrl,
      audioUrl
    };

    try {
      await firstValueFrom(this.api.createReport(reportData));
      this.submitting = false;
      this.submitSuccess = true;
      this.description = '';
      this.imageFile = null;
      this.imagePreview = null;
      this.audioBlob = null;
      this.audioUrl = null;
      setTimeout(() => {
        this.submitSuccess = false;
        this.cdr.detectChanges();
      }, 4000);
      this.loadMyReports();
      this.cdr.detectChanges();
    } catch (err: any) {
      console.error('Report submission failed:', err);
      this.submitting = false;
      this.cdr.detectChanges();
      alert('Failed to submit report. Error: ' + (err?.message || err?.error?.error || 'Unknown'));
    }
  }

  // ─── Track Reports ───
  async loadMyReports(): Promise<void> {
    if (!this.user) return;
    this.loadingReports = true;
    try {
      const reports = await firstValueFrom(this.api.getReportsByUser(this.user.id));
      this.myReports = reports;
      
      // Look for active mission to track
      const active = reports.find(r => r.status === 'Assigned' || r.status === 'OnTheWay');
      if (active) {
        if (this.activeTrackReport?.id !== active.id) {
          this.activeTrackReport = active;
          if (this.activeTab === 'track') setTimeout(() => this.initTrackMap(), 100);
        }
      } else {
        this.activeTrackReport = null;
        if (this.trackMap) {
          this.trackMap.remove();
          this.trackMap = null;
        }
      }
      
      this.loadingReports = false;
      this.cdr.detectChanges();
    } catch (err) {
      console.error('Failed to load reports:', err);
      this.myReports = [];
      this.loadingReports = false;
      this.cdr.detectChanges();
    }
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'Pending': return 'status-pending';
      case 'Assigned': return 'status-assigned';
      case 'OnTheWay': return 'status-otw';
      case 'Completed': return 'status-completed';
      default: return '';
    }
  }

  getTypeIcon(type: string): string {
    switch (type) {
      case 'Fire': return '🔥';
      case 'Medical': return '🏥';
      case 'Accident': return '🚗';
      default: return '⚠️';
    }
  }

  // ─── Shelters ───
  loadShelters(): void {
    this.api.getShelters().subscribe({
      next: (shelters) => {
        this.shelters = shelters;
        this.plotShelterMarkers();
      },
      error: () => this.shelters = []
    });
  }

  loadMyBookings(): void {
    if (!this.user) return;
    this.api.getBookingsByUser(this.user.id).subscribe({
      next: (bookings) => this.myBookings = bookings,
      error: () => this.myBookings = []
    });
  }

  private initShelterMap(): void {
    if (this.shelterMap) this.shelterMap.remove();
    const el = document.getElementById('user-shelter-map');
    if (!el) return;

    this.shelterMap = L.map('user-shelter-map').setView([this.userLat || 28.6139, this.userLng || 77.2090], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(this.shelterMap);

    this.plotShelterMarkers();
  }

  private plotShelterMarkers(): void {
    if (!this.shelterMap) return;
    this.shelterMarkers.forEach(m => this.shelterMap!.removeLayer(m));
    this.shelterMarkers = [];

    this.shelters.forEach(s => {
      if (s.location?.coordinates) {
        const [lng, lat] = s.location.coordinates;
        const available = s.capacity - s.bookedBeds;
        const color = available > 0 ? '#FF6B00' : '#666';

        const icon = L.divIcon({
          className: 'shelter-marker',
          html: `<div style="background:${color};color:#fff;padding:4px 10px;font-size:11px;font-weight:800;border-radius:6px;white-space:nowrap;font-family:monospace;">🏠 ${available}/${s.capacity}</div>`,
          iconSize: [80, 24],
          iconAnchor: [40, 12]
        });

        const marker = L.marker([lat, lng], { icon })
          .addTo(this.shelterMap!)
          .on('click', () => this.selectShelter(s));
        this.shelterMarkers.push(marker);
      }
    });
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
    if (!this.selectedShelter || !this.user) return;
    this.bookingLoading = true;
    this.bookingError = '';
    this.bookingSuccess = '';

    this.api.bookBed(this.selectedShelter.id, this.user.id, this.user.name).subscribe({
      next: () => {
        this.bookingSuccess = 'Bed booked successfully!';
        this.bookingLoading = false;
        this.selectedShelter.bookedBeds++;
        this.loadMyBookings();
        this.plotShelterMarkers();
      },
      error: (err) => {
        this.bookingError = err.error?.error || 'Failed to book bed';
        this.bookingLoading = false;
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

  logout(): void {
    this.auth.logout();
    this.ws.disconnect();
    this.router.navigate(['/']);
  }
}
