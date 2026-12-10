export type PortalAlertSeverity = 'critical' | 'warning' | 'info';

export type PortalAlertCategory =
  | 'emergency'
  | 'overdue_invoice'
  | 'service_outage'
  | 'attendance_anomaly'
  | 'ward_dues';

export interface IPortalAlert {
  id: string;
  category: PortalAlertCategory;
  severity: PortalAlertSeverity;
  priority: number;
  title: string;
  body: string;
  actionLabel: string;
  targetRoute: string;
  notificationId?: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface IPortalAlertsSummary {
  alerts: IPortalAlert[];
  unreadCount: number;
  generatedAt: string;
}
