import { Component, OnInit, OnDestroy, ElementRef, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { WebsocketService } from '../../core/services/websocket.service';
import { Subscription } from 'rxjs';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
  selector: 'app-admin-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-panel.component.html',
  styleUrl: './admin-panel.component.css'
})
export class AdminPanelComponent implements OnInit, OnDestroy {
  activeTab: 'dashboard' | 'emergencies' | 'shelters' = 'dashboard';
  user: any;

  // Analytics
  analytics: any = null;
  totalReports = 0;
  activeReports = 0;
  completedReports = 0;
  avgResponseTime = 0;

  // All reports
  allReports: any[] = [];
  filteredReports: any[] = [];
  filterStatus = '';
  filterType = '';
  loading = false;

  // Responders for override
  responders: any[] = [];

  // Charts
  private typeChart: Chart | null = null;
  private statusChart: Chart | null = null;

  // Toast
  toasts: { message: string; type: string }[] = [];

  // Shelters
  shelters: any[] = [];
  shelterForm = { name: '', address: '', latitude: 0, longitude: 0, capacity: 10, description: '' };
  showShelterForm = false;
  selectedShelterBookings: any[] = [];
  selectedShelterId = '';

  private wsSub: Subscription | null = null;

  constructor(
    private api: ApiService,
    private auth: AuthService,
    private ws: WebsocketService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.auth.loadFromStorage();
    this.user = this.auth.currentUser;
    if (!this.user || this.user.role !== 'admin') {
      this.router.navigate(['/']);
      return;
    }

    this.ws.connect(this.user.id, this.user.role);

    this.loadAnalytics();
    this.loadAllReports();
    this.loadResponders();
    this.loadShelters();

    this.wsSub = this.ws.messages$.subscribe(msg => {
      if (msg.type === 'NEW_EMERGENCY') {
        this.showToast('🚨 New emergency reported!', 'emergency');
        this.loadAllReports();
        this.loadAnalytics();
      }
      if (msg.type === 'STATUS_UPDATE') {
        this.loadAllReports();
        this.loadAnalytics();
      }
    });
  }

  ngOnDestroy(): void {
    this.wsSub?.unsubscribe();
    this.typeChart?.destroy();
    this.statusChart?.destroy();
  }

  switchTab(tab: 'dashboard' | 'emergencies' | 'shelters'): void {
    this.activeTab = tab;
    if (tab === 'dashboard') {
      setTimeout(() => this.renderCharts(), 200);
    }
  }

  // ─── Data Loading ───
  loadAnalytics(): void {
    this.api.getAnalytics().subscribe({
      next: (data) => {
        this.analytics = data;
        this.totalReports = data.total || 0;

        const byStatus = data.byStatus || [];
        this.activeReports = byStatus
          .filter((s: any) => s._id !== 'Completed')
          .reduce((sum: number, s: any) => sum + s.count, 0);
        this.completedReports = byStatus
          .filter((s: any) => s._id === 'Completed')
          .reduce((sum: number, s: any) => sum + s.count, 0);
        this.avgResponseTime = Math.round(data.avgResponseTime || 0);

        setTimeout(() => this.renderCharts(), 200);
      }
    });
  }

  loadAllReports(): void {
    this.loading = true;
    this.api.getReports().subscribe({
      next: (reports) => {
        this.allReports = reports;
        this.applyFilters();
        this.loading = false;
      },
      error: () => this.loading = false
    });
  }

  loadResponders(): void {
    this.api.getResponders().subscribe({
      next: (resp) => this.responders = resp
    });
  }

  applyFilters(): void {
    this.filteredReports = this.allReports.filter(r => {
      if (this.filterStatus && r.status !== this.filterStatus) return false;
      if (this.filterType && r.type !== this.filterType) return false;
      return true;
    });
  }

  // ─── Charts ───
  renderCharts(): void {
    this.renderTypeChart();
    this.renderStatusChart();
  }

  private renderTypeChart(): void {
    const canvas = document.getElementById('typeChart') as HTMLCanvasElement;
    if (!canvas || !this.analytics) return;

    if (this.typeChart) this.typeChart.destroy();

    const byType = this.analytics.byType || [];
    const labels = byType.map((t: any) => t._id || 'Unknown');
    const data = byType.map((t: any) => t.count);
    const colors = labels.map((l: string) => {
      switch (l) {
        case 'Fire': return '#e63946';
        case 'Medical': return '#118ab2';
        case 'Accident': return '#ffd166';
        default: return '#6b6b7b';
      }
    });

    this.typeChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{ data, backgroundColor: colors, borderWidth: 0 }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { position: 'bottom', labels: { color: '#a8a8b3', padding: 16 } }
        }
      }
    });
  }

  private renderStatusChart(): void {
    const canvas = document.getElementById('statusChart') as HTMLCanvasElement;
    if (!canvas || !this.analytics) return;

    if (this.statusChart) this.statusChart.destroy();

    const byStatus = this.analytics.byStatus || [];
    const labels = byStatus.map((s: any) => s._id || 'Unknown');
    const data = byStatus.map((s: any) => s.count);
    const colors = labels.map((l: string) => {
      switch (l) {
        case 'Pending': return '#e63946';
        case 'Assigned': return '#ffd166';
        case 'OnTheWay': return '#118ab2';
        case 'Completed': return '#06d6a0';
        default: return '#6b6b7b';
      }
    });

    this.statusChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Reports',
          data,
          backgroundColor: colors,
          borderRadius: 8,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a8a8b3' } },
          y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a8a8b3' } }
        },
        plugins: {
          legend: { display: false }
        }
      }
    });
  }

  // ─── Actions ───
  overrideAssignment(reportId: string, responderId: string): void {
    const responder = this.responders.find(r => r.id === responderId);
    if (!responder) return;

    this.api.overrideAssignment(reportId, responderId, responder.name).subscribe({
      next: () => {
        this.showToast('✅ Responder reassigned!', 'success');
        this.loadAllReports();
      },
      error: () => this.showToast('Failed to reassign', 'emergency')
    });
  }

  getTypeIcon(type: string): string {
    switch (type) { case 'Fire': return '🔥'; case 'Medical': return '🏥'; case 'Accident': return '🚗'; default: return '⚠️'; }
  }

  getStatusClass(status: string): string {
    switch (status) { case 'Pending': return 'status-pending'; case 'Assigned': return 'status-assigned'; case 'OnTheWay': return 'status-otw'; case 'Completed': return 'status-completed'; default: return ''; }
  }

  showToast(message: string, type: string): void {
    const toast = { message, type };
    this.toasts.push(toast);
    setTimeout(() => { const idx = this.toasts.indexOf(toast); if (idx >= 0) this.toasts.splice(idx, 1); }, 4000);
  }

  // ─── Shelter Management ───
  loadShelters(): void {
    this.api.getShelters().subscribe({
      next: (shelters) => this.shelters = shelters,
      error: () => this.shelters = []
    });
  }

  createShelter(): void {
    if (!this.shelterForm.name || !this.shelterForm.address || !this.shelterForm.capacity) {
      this.showToast('Please fill all required fields', 'emergency');
      return;
    }
    this.api.createShelter(this.shelterForm, this.user.id).subscribe({
      next: () => {
        this.showToast('✅ Shelter created successfully!', 'success');
        this.loadShelters();
        this.showShelterForm = false;
        this.shelterForm = { name: '', address: '', latitude: 0, longitude: 0, capacity: 10, description: '' };
      },
      error: () => this.showToast('Failed to create shelter', 'emergency')
    });
  }

  toggleShelterStatus(shelter: any): void {
    const newStatus = shelter.status === 'active' ? 'inactive' : 'active';
    this.api.updateShelter(shelter.id, { status: newStatus }).subscribe({
      next: () => {
        this.showToast('Shelter status updated', 'success');
        this.loadShelters();
      }
    });
  }

  viewBookings(shelterId: string): void {
    this.selectedShelterId = shelterId;
    this.api.getBookingsByShelter(shelterId).subscribe({
      next: (bookings) => this.selectedShelterBookings = bookings,
      error: () => this.selectedShelterBookings = []
    });
  }

  useMyLocation(): void {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(pos => {
        this.shelterForm.latitude = pos.coords.latitude;
        this.shelterForm.longitude = pos.coords.longitude;
        this.showToast('📍 Location captured', 'success');
      });
    }
  }

  logout(): void {
    this.auth.logout();
    this.ws.disconnect();
    this.router.navigate(['/']);
  }
}
