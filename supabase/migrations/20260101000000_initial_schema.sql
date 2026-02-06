-- AI Running Coach Database Schema
-- Initial migration

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- PROFILES TABLE
-- ============================================
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  units TEXT DEFAULT 'km' CHECK (units IN ('km', 'mi')),
  timezone TEXT DEFAULT 'UTC',
  experience_level TEXT CHECK (experience_level IN ('beginner', 'intermediate', 'advanced')),
  subscription_tier TEXT DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro')),
  subscription_expires_at TIMESTAMPTZ,
  onboarding_completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- USER PREFERENCES TABLE
-- ============================================
CREATE TABLE user_preferences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE UNIQUE,
  preferred_workout_days INTEGER[] DEFAULT ARRAY[2, 4], -- Tue, Thu
  unavailable_days INTEGER[] DEFAULT ARRAY[]::INTEGER[],
  max_long_run_km NUMERIC(5,1),
  preferred_long_run_day INTEGER DEFAULT 0, -- Sunday
  terrain_access TEXT[] DEFAULT ARRAY['road'],
  cross_training_options TEXT[] DEFAULT ARRAY[]::TEXT[],
  notifications_enabled BOOLEAN DEFAULT TRUE,
  notification_time TIME DEFAULT '07:00',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- DEVICE LINKS TABLE
-- ============================================
CREATE TABLE device_links (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('garmin', 'coros', 'apple_health', 'strava')),
  provider_user_id TEXT,
  access_token_encrypted TEXT,
  refresh_token_encrypted TEXT,
  token_expires_at TIMESTAMPTZ,
  scopes TEXT[],
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked')),
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, provider)
);

-- ============================================
-- PLANS TABLE
-- ============================================
CREATE TABLE plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT,
  goal_distance TEXT NOT NULL CHECK (goal_distance IN ('5k', '10k', 'half', 'marathon', 'ultra')),
  goal_date DATE NOT NULL,
  goal_time_seconds INTEGER,
  starting_weekly_km NUMERIC(5,1),
  target_weekly_km NUMERIC(5,1),
  experience_level TEXT NOT NULL CHECK (experience_level IN ('beginner', 'intermediate', 'advanced')),
  workouts_per_week INTEGER DEFAULT 2,
  questionnaire_data JSONB NOT NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  auto_adapt_enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for quick lookup of active plan
CREATE INDEX idx_plans_user_active ON plans(user_id, status) WHERE status = 'active';

-- ============================================
-- PLAN WEEKS TABLE
-- ============================================
CREATE TABLE plan_weeks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id UUID REFERENCES plans(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('base', 'build1', 'build2', 'peak', 'taper', 'race')),
  is_cutback BOOLEAN DEFAULT FALSE,
  target_volume_km NUMERIC(5,1),
  actual_volume_km NUMERIC(5,1),
  intensity_focus TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(plan_id, week_number)
);

CREATE INDEX idx_plan_weeks_plan ON plan_weeks(plan_id);
CREATE INDEX idx_plan_weeks_dates ON plan_weeks(start_date, end_date);

-- ============================================
-- PLAN DAYS TABLE
-- ============================================
CREATE TABLE plan_days (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id UUID REFERENCES plans(id) ON DELETE CASCADE,
  week_id UUID REFERENCES plan_weeks(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  workout_type TEXT NOT NULL CHECK (workout_type IN ('easy', 'workout', 'long_run', 'rest', 'cross_train', 'race')),
  title TEXT NOT NULL,
  description TEXT,
  purpose TEXT,
  target_distance_km NUMERIC(5,1),
  target_duration_min INTEGER,
  warmup_min INTEGER,
  cooldown_min INTEGER,
  target_metric TEXT CHECK (target_metric IN ('pace', 'hr', 'rpe')),
  target_zones JSONB,
  structured_steps JSONB,
  export_status JSONB DEFAULT '{}',
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'skipped', 'modified')),
  completed_activity_id UUID,
  notes TEXT,
  safety_warnings TEXT[] DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(plan_id, date)
);

CREATE INDEX idx_plan_days_plan ON plan_days(plan_id);
CREATE INDEX idx_plan_days_date ON plan_days(date);
CREATE INDEX idx_plan_days_week ON plan_days(week_id);

-- ============================================
-- ACTIVITIES TABLE
-- ============================================
CREATE TABLE activities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  plan_day_id UUID REFERENCES plan_days(id) ON DELETE SET NULL,
  source TEXT NOT NULL CHECK (source IN ('garmin', 'coros', 'apple_health', 'strava', 'manual')),
  external_id TEXT,
  activity_type TEXT,
  name TEXT,
  started_at TIMESTAMPTZ NOT NULL,
  duration_seconds INTEGER,
  distance_meters NUMERIC(10,1),
  elevation_gain_meters NUMERIC(6,1),
  avg_heart_rate INTEGER,
  max_heart_rate INTEGER,
  avg_pace_seconds_per_km NUMERIC(6,1),
  calories INTEGER,
  laps JSONB,
  splits JSONB,
  hr_zones_time JSONB,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(source, external_id)
);

CREATE INDEX idx_activities_user ON activities(user_id);
CREATE INDEX idx_activities_started ON activities(started_at DESC);
CREATE INDEX idx_activities_plan_day ON activities(plan_day_id);

-- ============================================
-- CHECK-INS TABLE
-- ============================================
CREATE TABLE check_ins (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  rpe INTEGER CHECK (rpe BETWEEN 1 AND 10),
  sleep_quality TEXT CHECK (sleep_quality IN ('poor', 'fair', 'good', 'excellent')),
  sleep_hours NUMERIC(3,1),
  soreness INTEGER CHECK (soreness BETWEEN 1 AND 5),
  soreness_location TEXT[],
  energy_level INTEGER CHECK (energy_level BETWEEN 1 AND 5),
  stress_level INTEGER CHECK (stress_level BETWEEN 1 AND 5),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, date)
);

CREATE INDEX idx_check_ins_user_date ON check_ins(user_id, date DESC);

-- ============================================
-- ADAPTATIONS TABLE
-- ============================================
CREATE TABLE adaptations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id UUID REFERENCES plans(id) ON DELETE CASCADE,
  triggered_by TEXT CHECK (triggered_by IN ('auto', 'user_request', 'safety')),
  week_start DATE,
  input_data JSONB NOT NULL,
  actions JSONB NOT NULL,
  rationale TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'applied')),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_adaptations_plan ON adaptations(plan_id);

-- ============================================
-- SHOES TABLE (Additional Feature)
-- ============================================
CREATE TABLE shoes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT,
  model TEXT,
  purchase_date DATE,
  initial_distance_km NUMERIC(6,1) DEFAULT 0,
  total_distance_km NUMERIC(6,1) DEFAULT 0,
  max_distance_km NUMERIC(6,1) DEFAULT 800,
  is_retired BOOLEAN DEFAULT FALSE,
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_shoes_user ON shoes(user_id);

-- ============================================
-- COACH CHAT HISTORY TABLE
-- ============================================
CREATE TABLE coach_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  suggested_actions JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_coach_messages_user ON coach_messages(user_id, created_at DESC);

-- ============================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================

-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE check_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE adaptations ENABLE ROW LEVEL SECURITY;
ALTER TABLE shoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE coach_messages ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- User preferences policies
CREATE POLICY "Users can manage own preferences" ON user_preferences
  FOR ALL USING (auth.uid() = user_id);

-- Device links policies
CREATE POLICY "Users can manage own device links" ON device_links
  FOR ALL USING (auth.uid() = user_id);

-- Plans policies
CREATE POLICY "Users can manage own plans" ON plans
  FOR ALL USING (auth.uid() = user_id);

-- Plan weeks policies
CREATE POLICY "Users can view own plan weeks" ON plan_weeks
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM plans WHERE plans.id = plan_weeks.plan_id AND plans.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can modify own plan weeks" ON plan_weeks
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM plans WHERE plans.id = plan_weeks.plan_id AND plans.user_id = auth.uid()
    )
  );

-- Plan days policies
CREATE POLICY "Users can view own plan days" ON plan_days
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM plans WHERE plans.id = plan_days.plan_id AND plans.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can modify own plan days" ON plan_days
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM plans WHERE plans.id = plan_days.plan_id AND plans.user_id = auth.uid()
    )
  );

-- Activities policies
CREATE POLICY "Users can manage own activities" ON activities
  FOR ALL USING (auth.uid() = user_id);

-- Check-ins policies
CREATE POLICY "Users can manage own check-ins" ON check_ins
  FOR ALL USING (auth.uid() = user_id);

-- Adaptations policies
CREATE POLICY "Users can view own adaptations" ON adaptations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM plans WHERE plans.id = adaptations.plan_id AND plans.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can modify own adaptations" ON adaptations
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM plans WHERE plans.id = adaptations.plan_id AND plans.user_id = auth.uid()
    )
  );

-- Shoes policies
CREATE POLICY "Users can manage own shoes" ON shoes
  FOR ALL USING (auth.uid() = user_id);

-- Coach messages policies
CREATE POLICY "Users can manage own coach messages" ON coach_messages
  FOR ALL USING (auth.uid() = user_id);

-- ============================================
-- FUNCTIONS AND TRIGGERS
-- ============================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add triggers for updated_at
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_preferences_updated_at
  BEFORE UPDATE ON user_preferences
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_plans_updated_at
  BEFORE UPDATE ON plans
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_plan_days_updated_at
  BEFORE UPDATE ON plan_days
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Trigger to create profile on signup
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to update shoe distance when activity is linked
CREATE OR REPLACE FUNCTION update_shoe_distance()
RETURNS TRIGGER AS $$
BEGIN
  -- If shoe is assigned to activity, update total distance
  IF NEW.shoe_id IS NOT NULL THEN
    UPDATE shoes
    SET total_distance_km = total_distance_km + (NEW.distance_meters / 1000)
    WHERE id = NEW.shoe_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Note: Add shoe_id column to activities if implementing shoe tracking
-- ALTER TABLE activities ADD COLUMN shoe_id UUID REFERENCES shoes(id);
-- CREATE TRIGGER update_shoe_distance_trigger
--   AFTER INSERT ON activities
--   FOR EACH ROW EXECUTE FUNCTION update_shoe_distance();
