import { Redirect } from 'expo-router';

/** Custom trackers are listed on the Trackers tab. */
export default function CustomIndex() {
  return <Redirect href="/trackers" />;
}
