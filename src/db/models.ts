import type { Recurrence } from '@/lib/dates';
import { repo, type Row } from './repo';

export interface Vehicle { name: string; brand: string | null; model: string | null; year: number | null; plate: string | null; vin: string | null; photo_uri: string | null; mileage: number | null; fuel_type: string | null; purchase_date: string | null; insurance_provider: string | null; insurance_policy: string | null; insurance_expiry: string | null; registration_expiry: string | null; notes: string | null }
export interface VehicleService { vehicle_id: string; service_type: string; date: string; mileage: number | null; cost: number | null; provider: string | null; notes: string | null; receipt_uri: string | null; next_date: string | null; next_mileage: number | null }
export interface Bill { name: string; amount: number; category: string; due_date: string; recurrence: Recurrence; payment_method: string | null; notes: string | null; receipt_uri: string | null; reminder_days: number | null; active: number }
export interface BillPayment { bill_id: string; amount: number; paid_on: string; period_due_date: string; method: string | null; notes: string | null; receipt_uri: string | null; transaction_id: string | null }
export interface GroceryList { name: string; store: string | null; is_template: number; shop_date: string | null; notes: string | null; completed_at: string | null }
export interface GroceryItem { list_id: string; name: string; quantity: number | null; unit: string | null; est_price: number | null; actual_price: number | null; store: string | null; category: string | null; priority: number | null; purchased: number; purchased_at: string | null; recurring: number; favorite: number }
export interface Account { name: string; type: string; institution: string | null; currency: string | null; opening_balance: number; archived: number; is_emergency: number; notes: string | null }
export interface Category { name: string; kind: 'income' | 'expense'; icon: string | null; color: string | null; budget: number | null }
export interface Transaction { kind: 'income' | 'expense' | 'transfer'; amount: number; account_id: string | null; to_account_id: string | null; category_id: string | null; date: string; payee: string | null; notes: string | null; receipt_uri: string | null; recurring_id: string | null; source_type: string | null; source_id: string | null }
export interface RecurringTransaction { kind: 'income' | 'expense' | 'transfer'; amount: number; account_id: string | null; to_account_id: string | null; category_id: string | null; payee: string | null; notes: string | null; recurrence: Recurrence; next_date: string; end_date: string | null; active: number }
export interface Goal { name: string; kind: string; target: number; target_date: string | null; color: string | null; recurring_amount: number | null; recurring_rule: Recurrence | null; account_id: string | null; notes: string | null; completed_at: string | null }
export interface GoalContribution { goal_id: string; amount: number; date: string; note: string | null }
export interface Debt { name: string; kind: 'debt' | 'loan' | 'credit_card'; lender: string | null; principal: number; balance: number; interest_rate: number | null; min_payment: number | null; due_day: number | null; start_date: string | null; notes: string | null }
export interface DebtPayment { debt_id: string; amount: number; date: string; note: string | null }
export interface Task { title: string; notes: string | null; due_date: string | null; due_time: string | null; priority: number; category: string | null; recurrence: Recurrence; completed_at: string | null; checklist: string | null; attachment_uri: string | null; source_type: string | null; source_id: string | null }
export interface TaskCompletion { task_id: string; occurrence_date: string; completed_at: string }
export interface CalEvent { title: string; kind: 'appointment' | 'event' | 'birthday' | 'anniversary' | 'reminder'; date: string; start_time: string | null; end_time: string | null; all_day: number; location: string | null; notes: string | null; recurrence: Recurrence; reminder_minutes: number | null }
export interface HouseholdItem { name: string; kind: string; category: string | null; location: string | null; brand: string | null; model: string | null; serial: string | null; purchase_date: string | null; purchase_price: number | null; warranty_expiry: string | null; interval_days: number | null; last_done: string | null; next_due: string | null; quantity: number | null; notes: string | null; photo_uri: string | null }
export interface HouseholdLog { item_id: string; date: string; cost: number | null; notes: string | null }
export interface Doc { title: string; category: string; file_name: string | null; mime: string | null; size: number | null; file_path: string | null; encrypted: number; expiry_date: string | null; notes: string | null; linked_type: string | null; linked_id: string | null }
export interface CustomField { key: string; label: string; type: 'text' | 'number' | 'money' | 'date' | 'bool' }
export interface CustomTracker { name: string; icon: string | null; color: string | null; fields: string; reminder_rule: Recurrence | null; reminder_time: string | null; reminder_anchor: string | null }
export interface CustomEntry { tracker_id: string; date: string; data: string; notes: string | null }
export interface Note { title: string; body: string | null; pinned: number }

export type R<T> = Row & T;

export const db = {
  vehicles: repo<Vehicle & Record<string, unknown>>('vehicles'),
  vehicleServices: repo<VehicleService & Record<string, unknown>>('vehicle_services'),
  bills: repo<Bill & Record<string, unknown>>('bills'),
  billPayments: repo<BillPayment & Record<string, unknown>>('bill_payments'),
  groceryLists: repo<GroceryList & Record<string, unknown>>('grocery_lists'),
  groceryItems: repo<GroceryItem & Record<string, unknown>>('grocery_items'),
  accounts: repo<Account & Record<string, unknown>>('accounts'),
  categories: repo<Category & Record<string, unknown>>('categories'),
  transactions: repo<Transaction & Record<string, unknown>>('transactions'),
  recurring: repo<RecurringTransaction & Record<string, unknown>>('recurring_transactions'),
  goals: repo<Goal & Record<string, unknown>>('goals'),
  goalContributions: repo<GoalContribution & Record<string, unknown>>('goal_contributions'),
  debts: repo<Debt & Record<string, unknown>>('debts'),
  debtPayments: repo<DebtPayment & Record<string, unknown>>('debt_payments'),
  tasks: repo<Task & Record<string, unknown>>('tasks'),
  taskCompletions: repo<TaskCompletion & Record<string, unknown>>('task_completions'),
  events: repo<CalEvent & Record<string, unknown>>('events'),
  household: repo<HouseholdItem & Record<string, unknown>>('household_items'),
  householdLogs: repo<HouseholdLog & Record<string, unknown>>('household_logs'),
  documents: repo<Doc & Record<string, unknown>>('documents'),
  trackers: repo<CustomTracker & Record<string, unknown>>('custom_trackers'),
  entries: repo<CustomEntry & Record<string, unknown>>('custom_entries'),
  notes: repo<Note & Record<string, unknown>>('notes'),
};
