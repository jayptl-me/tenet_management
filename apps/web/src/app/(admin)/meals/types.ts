export interface MealFeedbackDetail {
  _id: string;
  date: string;
  mealType: string;
  rating: number;
  status: string;
  comment?: string;
  categories?: string[];
  createdAt: string;
  tenant?: {
    _id?: string;
    bedId?: string | null;
    user?: { _id?: string; name?: string; email?: string; phone?: string } | null;
    room?: {
      _id?: string;
      roomNumber?: string;
      floor?: { _id?: string; label?: string } | null;
    } | null;
  } | null;
}
