export type StockingEvent={
 deliveryId?:string;
 date:string;
 through?:string;
 datePrecision?:'month';
 status:'confirmed'|'scheduled';
 species:string;
 quantity:number|null;
 size:string|null;
 fishPerPound?:number;
 lifeStage?:string;
 sourceIds:string[];
 notes?:string;
 /** Legacy: the releasing hatchery on some older WDFW records. The app does not read it. */
 hatchery?:string;
};
export type StockingReview={
 waterbody:string;
 status:'confirmed-record'|'schedule-only'|'no-record'|'discontinued'|'private-managed'|'unavailable';
 summary:string;
 limitation?:string;
 checkedAt:string;
 nextReviewAt:string;
 sourceIds:string[];
 events:StockingEvent[];
};
