import OxygenMapView from '@/components/oxygen-map/OxygenMapView';
import { TERMINAL_FONT_VARS } from '../fonts';

export const metadata = {
  title: 'Oxygen & Pressure Evidence Map | PROJECT PYROS',
  description:
    'Interactive NASA PSI microgravity combustion evidence map across oxygen concentration and atmospheric pressure.',
};

export default function OxygenMapPage() {
  return <OxygenMapView fontClassName={TERMINAL_FONT_VARS} />;
}
