import { Spinner } from '@gfazioli/mantine-spinner'
import { Center, Stack } from '@mantine/core'

export function LoadingScreen({ height = '100%' }: { height?: string }) {
    return (
        <Center h={height}>
            <Stack align="center" gap="xs" w="100%">
                <Spinner
                    color="#f1396b"
                    duration={1_900}
                    inner={50}
                    segments={30}
                    size={136}
                    strokeLinecap="round"
                    thickness={2.5}
                />
            </Stack>
        </Center>
    )
}
