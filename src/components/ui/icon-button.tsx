import { Button, type ButtonProps } from './button'

export interface IconButtonProps extends ButtonProps {}

export const IconButton = (props: IconButtonProps) => {
  // Icon controls stay neutral; the accent is for primary actions and state.
  return <Button px="0" py="0" colorPalette="gray" {...props} />
}
