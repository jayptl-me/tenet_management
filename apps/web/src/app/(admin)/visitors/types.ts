export interface GateWriteResult {
  success: boolean;
  data?: {
    _id?: string;
    status?: string;
    actualArrival?: string;
    actualDeparture?: string;
    expectedArrival?: string;
  };
}
