import asyncio
from main import app, lifespan

async def main():
    async with lifespan(app):
        print('Backend fully started OK')

if __name__ == '__main__':
    asyncio.run(main())
