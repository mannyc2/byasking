/**
 * Stands in for the React Native style processors, which are written in Flow
 * and talk to the phone. They turn a style into the form iOS reads; the
 * gallery wants it as it was written, so `NativeView` can write it as CSS.
 */
export default <A>(value: A): A => value
