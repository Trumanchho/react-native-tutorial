import { Link } from 'expo-router'
import { Text, View } from 'react-native'

const SignUp = () => {
  return (
    <View>
      <Text>SignUp
      </Text>
      <Link href="/(auth)/sign-up">Create Account</Link>
    </View>
  )
}

export default SignUp