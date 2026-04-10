import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // ─── Auth ───
  demoLogin(name: string, role: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/demo`, { name, role });
  }

  signup(name: string, email: string, password: string, role: string, securityCode?: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/signup`, { name, email, password, role, securityCode });
  }

  login(email: string, password: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/login`, { email, password });
  }

  // ─── Reports ───
  createReport(data: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/report`, data);
  }

  getReports(status?: string, type?: string): Observable<any[]> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (type) params = params.set('type', type);
    return this.http.get<any[]>(`${this.baseUrl}/reports`, { params });
  }

  getReportById(id: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/reports/${id}`);
  }

  getReportsByUser(userId: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/reports/user/${userId}`);
  }

  getNearbyReports(lng: number, lat: number, radius: number = 50000): Observable<any[]> {
    const params = new HttpParams()
      .set('lng', lng.toString())
      .set('lat', lat.toString())
      .set('radius', radius.toString());
    return this.http.get<any[]>(`${this.baseUrl}/reports/nearby`, { params });
  }

  acceptReport(reportId: string, responderId: string, responderName: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/reports/${reportId}/accept`, {
      responderId, responderName
    });
  }

  updateStatus(reportId: string, status: string): Observable<any> {
    return this.http.put(`${this.baseUrl}/reports/${reportId}/status`, { status });
  }

  overrideAssignment(reportId: string, responderId: string, responderName: string): Observable<any> {
    return this.http.put(`${this.baseUrl}/reports/${reportId}/assign`, {
      responderId, responderName
    });
  }

  getAnalytics(): Observable<any> {
    return this.http.get(`${this.baseUrl}/analytics`);
  }

  // ─── Users ───
  updateLocation(userId: string, longitude: number, latitude: number): Observable<any> {
    return this.http.put(`${this.baseUrl}/users/${userId}/location`, { longitude, latitude });
  }

  getResponders(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/users/responders`);
  }

  // ─── Uploads ───
  uploadImage(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('image', file);
    return this.http.post(`${this.baseUrl}/upload/image`, formData);
  }

  uploadAudio(blob: Blob): Observable<any> {
    const formData = new FormData();
    formData.append('audio', blob, 'recording.webm');
    return this.http.post(`${this.baseUrl}/upload/audio`, formData);
  }

  // ─── Shelters ───
  createShelter(data: any, createdBy: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/shelters?createdBy=${createdBy}`, data);
  }

  getShelters(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/shelters`);
  }

  getShelterById(id: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/shelters/${id}`);
  }

  getNearbyShelters(lng: number, lat: number, radius: number = 50000): Observable<any[]> {
    const params = new HttpParams()
      .set('lng', lng.toString())
      .set('lat', lat.toString())
      .set('radius', radius.toString());
    return this.http.get<any[]>(`${this.baseUrl}/shelters/nearby`, { params });
  }

  updateShelter(id: string, data: any): Observable<any> {
    return this.http.put(`${this.baseUrl}/shelters/${id}`, data);
  }

  bookBed(shelterId: string, userId: string, userName: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/shelters/${shelterId}/book`, { userId, userName });
  }

  cancelBooking(bookingId: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/bookings/${bookingId}`);
  }

  getBookingsByShelter(shelterId: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/shelters/${shelterId}/bookings`);
  }

  getBookingsByUser(userId: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/bookings/user/${userId}`);
  }
}
