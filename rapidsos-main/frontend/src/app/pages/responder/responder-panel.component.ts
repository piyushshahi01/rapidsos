import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { LocationService } from '../../core/services/location.service';
import { WebsocketService } from '../../core/services/websocket.service';
import { Subscription, firstValueFrom } from 'rxjs';
import * as L from 'leaflet';

@Component({
  selector: 'app-responder-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './responder-panel.component.html',
  styleUrl: './responder-panel.component.css'
})
export class ResponderPanelComponent implements OnInit, OnDestroy {
  activeTab: 'nearby' | 'mission' = 'nearby';
  user: any;

  // Location
  myLat = 28.6139;
  myLng = 77.2090;

  // Nearby emergencies
  nearbyReports: any[] = [];
  loadingNearby = false;

  // Active mission
  activeMission: any = null;

  // Map
  private map: L.Map | null = null;
  private missionMap: L.Map | null = null;

  // Toast
  toasts: { message: string; type: string }[] = [];

  // Markers for live tracking
  private responderMarker: L.Marker | null = null;
  private targetMarker: L.Marker | null = null;
  private missionLine: L.Polyline | null = null;

  private wsSub: Subscription | null = null;
  private posSub: Subscription | null = null;

  constructor(
    private api: ApiService,
    private auth: AuthService,
    private location: LocationService,
    private ws: WebsocketService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.auth.loadFromStorage();
    this.user = this.auth.currentUser;
    if (!this.user || this.user.role !== 'responder') {
      this.router.navigate(['/']);
      return;
    }

    this.ws.connect(this.user.id, this.user.role);

    // Get location
    this.location.getCurrentPosition().then(async pos => {
      this.myLat = pos.lat;
      this.myLng = pos.lng;
      try {
        await firstValueFrom(this.api.updateLocation(this.user.id, pos.lng, pos.lat));
      } catch (e) { console.error('Failed to update location:', e); }
      this.loadNearbyReports();
      setTimeout(() => this.initMap(), 200);
    }).catch(() => {
      this.loadNearbyReports();
      setTimeout(() => this.initMap(), 200);
    });

    // Watch for real-time updates
    this.wsSub = this.ws.messages$.subscribe(msg => {
      if (msg.type === 'NEW_EMERGENCY') {
        this.showToast('🚨 New emergency reported nearby!', 'emergency');
        this.loadNearbyReports();
      }
      if (msg.type === 'STATUS_UPDATE' && this.activeMission) {
        const updated = msg.payload;
        if (updated.id === this.activeMission.id) {
          this.activeMission = updated;
        }
      }
      if (msg.type === 'USER_LOCATION' && this.activeMission) {
        const updatedLoc = msg.payload;
        if (this.activeMission.reporterId === updatedLoc.userId || !updatedLoc.userId) {
          // Update location locally
          if (this.activeMission.location && this.activeMission.location.coordinates) {
            this.activeMission.location.coordinates[0] = updatedLoc.lng;
            this.activeMission.location.coordinates[1] = updatedLoc.lat;
          }
          this.updateMissionMapMarkers();
        }
      }
    });

    // Handle local position changes
    this.posSub = this.location.position$.subscribe(pos => {
      if (pos) {
        this.myLat = pos.lat;
        this.myLng = pos.lng;
        // Broadcast location to user if on an active mission
        if (this.activeMission && this.activeMission.reporterId) {
          this.ws.send({
            type: 'LOCATION_UPDATE',
            payload: {
              targetUserId: this.activeMission.reporterId,
              userId: this.user.id,
              lat: pos.lat,
              lng: pos.lng
            }
          });
        }
        // Update mission map markers live
        if (this.activeTab === 'mission') {
          this.updateMissionMapMarkers();
        }
      }
    });

    // Start location watching
    this.location.watchPosition();
  }

  ngOnDestroy(): void {
    this.wsSub?.unsubscribe();
    this.posSub?.unsubscribe();
    this.location.stopWatching();
    this.map?.remove();
    this.missionMap?.remove();
  }

  switchTab(tab: 'nearby' | 'mission'): void {
    this.activeTab = tab;
    if (tab === 'nearby') {
      setTimeout(() => this.initMap(), 100);
    }
    if (tab === 'mission' && this.activeMission) {
      setTimeout(() => this.initMissionMap(), 100);
    }
  }

  // ─── Map ───
  private initMap(): void {
    if (this.map) this.map.remove();
    const container = document.getElementById('responder-map');
    if (!container) return;

    this.map = L.map('responder-map').setView([this.myLat, this.myLng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(this.map);

    // Responder marker (blue)
    const blueIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="width:22px;height:22px;background:#118ab2;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>',
      iconSize: [22, 22], iconAnchor: [11, 11]
    });
    L.marker([this.myLat, this.myLng], { icon: blueIcon }).addTo(this.map).bindPopup('You');

    // Emergency markers
    const redIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="width:18px;height:18px;background:#e63946;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>',
      iconSize: [18, 18], iconAnchor: [9, 9]
    });

    this.nearbyReports.forEach(r => {
      if (r.location?.coordinates) {
        L.marker([r.location.coordinates[1], r.location.coordinates[0]], { icon: redIcon })
          .addTo(this.map!)
          .bindPopup(`<b>${r.type}</b><br>${r.description?.substring(0, 60)}...`);
      }
    });
  }

  private initMissionMap(): void {
    if (this.missionMap) this.missionMap.remove();
    const container = document.getElementById('mission-map');
    if (!container || !this.activeMission) return;

    const targetLat = this.activeMission.location?.coordinates?.[1] || this.myLat;
    const targetLng = this.activeMission.location?.coordinates?.[0] || this.myLng;

    this.missionMap = L.map('mission-map').setView([(this.myLat + targetLat) / 2, (this.myLng + targetLng) / 2], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(this.missionMap);

    const blueIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="width:22px;height:22px;background:#118ab2;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>',
      iconSize: [22, 22], iconAnchor: [11, 11]
    });
    const redIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="width:22px;height:22px;background:#e63946;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>',
      iconSize: [22, 22], iconAnchor: [11, 11]
    });

    this.responderMarker = L.marker([this.myLat, this.myLng], { icon: blueIcon }).addTo(this.missionMap).bindPopup('You');
    this.targetMarker = L.marker([targetLat, targetLng], { icon: redIcon }).addTo(this.missionMap).bindPopup('Emergency');

    // Draw line between
    this.missionLine = L.polyline([[this.myLat, this.myLng], [targetLat, targetLng]], {
      color: '#e63946', weight: 3, dashArray: '10, 10'
    }).addTo(this.missionMap);

    this.missionMap.fitBounds([[this.myLat, this.myLng], [targetLat, targetLng]], { padding: [50, 50] });
  }

  private updateMissionMapMarkers(): void {
    if (!this.missionMap || !this.activeMission) return;
    const targetLat = this.activeMission.location?.coordinates?.[1] || this.myLat;
    const targetLng = this.activeMission.location?.coordinates?.[0] || this.myLng;

    if (this.responderMarker) {
      this.responderMarker.setLatLng([this.myLat, this.myLng]);
    }
    if (this.targetMarker) {
      this.targetMarker.setLatLng([targetLat, targetLng]);
    }
    if (this.missionLine) {
      this.missionLine.setLatLngs([[this.myLat, this.myLng], [targetLat, targetLng]]);
    }
  }

  // ─── Load Nearby ───
  async loadNearbyReports(): Promise<void> {
    this.loadingNearby = true;
    try {
      // Try nearby query first (requires 2dsphere index)
      let reports: any[];
      try {
        reports = await firstValueFrom(this.api.getNearbyReports(this.myLng, this.myLat, 50000));
      } catch {
        // Fallback: load all pending/assigned reports if geospatial query fails
        console.warn('Nearby query failed, loading all reports as fallback');
        reports = await firstValueFrom(this.api.getReports('Pending'));
      }
      this.nearbyReports = reports.map(r => ({
        ...r,
        distance: this.getDistance(r)
      }));
      this.loadingNearby = false;
      setTimeout(() => {
        this.initMap();
        this.cdr.detectChanges();
      }, 100);
      this.cdr.detectChanges();
    } catch (err) {
      console.error('Failed to load reports:', err);
      this.nearbyReports = [];
      this.loadingNearby = false;
      this.cdr.detectChanges();
    }
  }

  getDistance(report: any): string {
    if (!report.location?.coordinates) return '?';
    const d = this.location.getDistance(
      this.myLat, this.myLng,
      report.location.coordinates[1],
      report.location.coordinates[0]
    );
    return d < 1 ? `${(d * 1000).toFixed(0)}m` : `${d.toFixed(1)}km`;
  }

  // ─── Accept Mission ───
  async acceptMission(report: any): Promise<void> {
    try {
      const updated = await firstValueFrom(this.api.acceptReport(report.id, this.user.id, this.user.name));
      this.activeMission = updated;
      this.showToast('✅ Mission accepted!', 'success');
      this.switchTab('mission');
      this.loadNearbyReports();
      this.cdr.detectChanges();
    } catch (err) {
      console.error('Failed to accept:', err);
      this.showToast('Failed to accept mission', 'emergency');
      this.cdr.detectChanges();
    }
  }

  // ─── Update Status ───
  async updateMissionStatus(status: string): Promise<void> {
    if (!this.activeMission) return;
    try {
      const updated = await firstValueFrom(this.api.updateStatus(this.activeMission.id, status));
      this.activeMission = updated;
      if (status === 'Completed') {
        this.showToast('✅ Mission completed!', 'success');
        this.activeMission = null;
        this.switchTab('nearby');
        this.loadNearbyReports();
      } else {
        this.showToast('Status updated: ' + status, 'info');
      }
      this.cdr.detectChanges();
    } catch {
      this.showToast('Failed to update status', 'emergency');
      this.cdr.detectChanges();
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

  getPriorityClass(priority: string): string {
    switch (priority) {
      case 'High': return 'priority-high';
      case 'Medium': return 'priority-medium';
      case 'Low': return 'priority-low';
      default: return '';
    }
  }

  showToast(message: string, type: string): void {
    const toast = { message, type };
    this.toasts.push(toast);
    setTimeout(() => {
      const idx = this.toasts.indexOf(toast);
      if (idx >= 0) this.toasts.splice(idx, 1);
    }, 4000);
  }

  logout(): void {
    this.auth.logout();
    this.ws.disconnect();
    this.location.stopWatching();
    this.router.navigate(['/']);
  }
}
